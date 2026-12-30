"""Official NTA JEE Main B.Tech papers (TCS iON PDFs) + NTA final answer keys -> question pictures and JSONL.

In these PDFs every question stem and every option is one picture, and the text layer carries only the question ID
and the option IDs. The NTA final key lists `question id -> correct option id` (or the number, for numerical-value
questions). So nothing is transcribed and no answer is guessed: the pictures are cut out as printed, options are
relabelled A-D in printed order, and the key is joined by ID.

  python scripts/extract/jee/papers.py --src <dir with main/*.pdf, keys.json> --out <dir>
"""
import argparse, collections, glob, json, os, re, subprocess, tempfile
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pymupdf
from PIL import Image, ImageDraw, ImageFont

pymupdf.TOOLS.mupdf_display_errors(False)
SCALE = 2.0
MONTH = {"Jan": 1, "Feb": 2, "Apr": 4}
FONT = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 22)
SUBJ = {"mathematics": "mathematics", "physics": "physics", "chemistry": "chemistry"}


def blocks(pdf):
    """Questions in reading order: header fields, stem pictures and option (id, picture) pairs."""
    out, cur, subject = [], None, None
    for pno, page in enumerate(pdf):
        rows = []
        for w in sorted(page.get_text("words"), key=lambda w: (w[1], w[0])):
            if rows and abs(rows[-1][0] - w[1]) < 3:
                rows[-1][2].append(w)
            else:
                rows.append([w[1], w[3], [w]])
        lines = [(a, b, " ".join(w[4] for w in sorted(ws, key=lambda w: w[0]))) for a, b, ws in rows]
        items = [("t", a, b, t) for a, b, t in lines]
        ids = [(a, b, re.fullmatch(r"(\d{7,12})\.", t).group(1)) for a, b, t in lines if re.fullmatch(r"\d{7,12}\.", t)]
        used = {}
        stems = []
        for im in page.get_image_info():
            box = tuple(im["bbox"])
            near = [i for i in ids if abs(i[1] - box[3]) < 9 and box[0] > 80]
            if near:
                used.setdefault(min(near, key=lambda i: abs(i[1] - box[3]))[2] + f"@{min(near, key=lambda i: abs(i[1] - box[3]))[0]:.0f}", []).append(box)
            else:
                stems.append(box)
        items += [("s", b[1], b[3], b) for b in stems]
        for kind, top, bottom, v in sorted(items, key=lambda x: x[1]):
            if kind == "s":
                if cur is not None:
                    cur["stem" if not cur["opts_seen"] else "stray"].append((pno, v))
                continue
            m = re.match(r"(Mathematics|Physics|Chemistry)\b", v, re.I)
            if m and "Section" in v:
                subject = SUBJ[m.group(1).lower()]
            m = re.search(r"Question Number : (\d+) Question Id : (\d+) Question Type : (\w+)", v)
            if m:
                cur = dict(no=int(m.group(1)), id=m.group(2), type=m.group(3), subject=subject, stem=[], stray=[], opts=[], opts_seen=False, page=pno + 1)
                out.append(cur)
                continue
            if cur is None:
                continue
            if v.startswith("Options :") or v.startswith("Response Type"):
                cur["opts_seen"] = True
            m = re.fullmatch(r"(\d{7,12})\.", v)
            if m:
                cur["opts_seen"] = True
                cur["opts"].append((m.group(1), [(pno, b) for b in used.get(f"{m.group(1)}@{top:.0f}", [])]))
    return out


def crop(doc, cache, part):
    """One picture as printed; None when blank, or when the PDF's picture data is damaged (colour noise, grey fill)."""
    pno, (x0, y0, x1, y1) = part
    px = doc[pno].get_pixmap(matrix=pymupdf.Matrix(SCALE, SCALE), clip=pymupdf.Rect(x0, y0, x1, y1), alpha=False)
    rgb = Image.frombytes("RGB", (px.width, px.height), px.samples)
    a = np.asarray(rgb).astype(int)
    colour = ((a.max(2) - a.min(2)) > 90).sum()
    g = a.mean(2)
    flat = ((g > 110) & (g < 150)).mean()
    if colour > 60 or flat > 0.12:
        return None
    c = rgb.convert("L")
    ink = c.point(lambda p: 255 if p < 200 else 0).getbbox()
    if not ink:
        return None
    return c.crop((0, ink[1], min(ink[2] + 2, c.width), ink[3])) if ink[0] < 30 else c.crop(ink)


def compose(stem, opts):
    rows = [(0, "", s) for s in stem] + [(46, "ABCD"[i], o) for i, o in enumerate(opts)]
    w = max(x + im.width for x, _, im in rows) + 24
    h = sum(max(im.height, 30) + 16 for _, _, im in rows) + 14
    out = Image.new("L", (w, h), 255)
    d = ImageDraw.Draw(out)
    y = 12
    for x, lab, im in rows:
        rh = max(im.height, 30)
        out.paste(im, (12 + x, y + (rh - im.height) // 2))
        if lab:
            # white letter on a black badge: many questions use (A)-(E) inside their own text
            d.rounded_rectangle((12, y + rh / 2 - 14, 40, y + rh / 2 + 14), 6, fill=0)
            d.text((26, y + rh / 2), lab, font=FONT, fill=255, anchor="mm")
        y += rh + 16
    return out


def paper(args):
    f, keys, out = args
    m = re.search(r"B_Tech_(\d+)\w\w_(\w{3})_(\d{4})_Shift_(\d)", f)
    day, mon, year, shift = int(m.group(1)), MONTH[m.group(2)], int(m.group(3)), int(m.group(4))
    pid = f"{year}_JEE-Main_{mon:02d}{day:02d}-S{shift}"
    rows, bad = [], collections.Counter()
    try:
        fixed = os.path.join(tempfile.mkdtemp(), "p.pdf")
        subprocess.run(["qpdf", f, fixed], capture_output=True)  # several NTA files have a broken xref table
        pdf = pymupdf.open(fixed)
        bl = blocks(pdf)
    except Exception as e:
        return pid, [], {"unreadable: " + type(e).__name__: 1}
    doc = pdf
    cache = {}
    byid = collections.OrderedDict()
    for b in bl:
        byid.setdefault(b["id"], []).append(b)
    for qid, vs in byid.items():
        imgs = []
        why = None
        for b in vs[:2]:
            n = 4 if b["type"] == "MCQ" else 0
            if b["stray"] or not b["stem"] or len(b["opts"]) != n or any(not o[1] for o in b["opts"]):
                why = "incomplete picture set"
                imgs.append(None)
                continue
            st = [crop(doc, cache, p) for p in b["stem"]]
            op = [[crop(doc, cache, p) for p in o[1]] for o in b["opts"]]
            if None in st or any(len(o) != 1 or o[0] is None for o in op):
                why = "blank or damaged picture"
                imgs.append(None)
                continue
            imgs.append(compose(st, [o[0] for o in op]))
        first = vs[0]
        good = next((b for b, i in zip(vs, imgs) if i is not None), None)
        if good is None:
            bad[why] += 1
            continue
        k = keys.get(qid)
        row = dict(id=f"{pid}_q{first['no']}", paper=pid, year=year, date=f"{year}-{mon:02d}-{day:02d}", shift=shift, q_no=first["no"], nta_id=qid,
                   type=first["type"], subject=first["subject"], answer=None, answer_numeric=None, key=k[0] if k else None, pages=[b["page"] for b in vs], langs=len([i for i in imgs if i]))
        if k:
            a = k[0]
            if re.fullmatch(r"drop(ped)?", a, re.I):
                row["answer"] = "BONUS"
            elif first["type"] == "MCQ":
                order = [o[0] for o in good["opts"]]
                labs = ["ABCD"[order.index(x)] for x in re.findall(r"\d+", a) if x in order]
                if len(labs) == len(re.findall(r"\d+", a)):
                    row["answer"] = ",".join(sorted(set(labs)))
            else:
                parts = re.split(r"\s*(?:or|,)\s*", a, flags=re.I)
                if all(re.fullmatch(r"-?\d+(\.\d+)?", p) for p in parts):
                    row["answer_numeric"] = "|".join(parts)
        os.makedirs(f"{out}/img", exist_ok=True)
        for j, i in enumerate(imgs):
            if i is not None:
                i.save(f"{out}/img/{row['id']}_v{j}.png")
        row["variants"] = [j for j, i in enumerate(imgs) if i is not None]
        rows.append(row)
    return pid, rows, dict(bad)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    keys = json.load(open(f"{a.src}/keys.json"))
    fs = sorted(glob.glob(f"{a.src}/main/B_Tech*.pdf"))
    allrows = []
    with ProcessPoolExecutor(2) as ex:
        for pid, rows, bad in ex.map(paper, [(f, keys, a.out) for f in fs]):
            c = collections.Counter((r["subject"], r["type"]) for r in rows)
            keyed = sum(1 for r in rows if r["answer"] or r["answer_numeric"])
            print(pid, len(rows), "keyed", keyed, "bad", bad, dict(c) if len(c) != 6 else "", flush=True)
            allrows += rows
    os.makedirs(a.out, exist_ok=True)
    with open(f"{a.out}/raw.jsonl", "w") as fh:
        for r in allrows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print("total", len(allrows))
