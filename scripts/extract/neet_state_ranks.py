"""Closing ranks of state NEET UG counsellings that publish them (state quota), for the NEET college page.

  python scripts/extract/neet_state_ranks.py fetch <folder>   official files → <folder>
  python scripts/extract/neet_state_ranks.py build <folder>   → data/processed/neet_state_closing.json
  python scripts/extract/neet_state_ranks.py check <folder>   Bihar 2025 closing ranks tested on 2026

All ranks are NEET all-India ranks. Closing rank = highest rank given a seat in any of the rounds named in SOURCES (each round's file
lists only that round's seats). The lists of Madhya Pradesh (round 1), Haryana and Jharkhand name students: only the highest rank of each
seat group is kept, never a name, a roll number or a date of birth. Jharkhand prints its own merit rank; the all-India rank of the same
application comes from its merit list. Left out: disability, defence, NRI, minority, "reserved category girl" (Bihar), in-service, freedom
fighter and government-school seats, and seats for students from other states.
"""
import json, math, random, re, sys
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "data/processed/neet_state_closing.json"
BIHAR = "https://bceceboard.bihar.gov.in/pdf_Web/"
MP = "https://dme.mponline.gov.in"
FILES = {**{f"bihar_2026_{n}": f"{BIHAR}UGMAC26_OCR_R{n}.pdf" for n in (1, 2, 3)}, "bihar_2025_12": f"{BIHAR}UGMAC25_SOCRANK.pdf",
         **{f"haryana_2026_{n}": f"https://uhsrugcounselling.com/Images/Notifications/{k}.PDF" for n, k in ((1, 162), (2, 175), (3, 186))},
         **{f"jharkhand_2026_{n}": f"https://jceceb.jharkhand.gov.in/download/{k}.pdf" for n, k in (("merit", 2091), (1, 2118), (2, 2162), (3, 2224))}}
SOURCES = [
    {"id": "bihar", "state": "Bihar", "year": 2026, "rounds": "rounds 1 to 3", "url": "https://bceceboard.bihar.gov.in"},
    {"id": "mp", "state": "Madhya Pradesh", "year": 2026, "rounds": "rounds 1, 2 and the mop-up round", "url": "https://dme.mponline.gov.in"},
    {"id": "haryana", "state": "Haryana", "year": 2026, "rounds": "rounds 1 to 3", "url": "https://uhsrugcounselling.com"},
    {"id": "jharkhand", "state": "Jharkhand", "year": 2026, "rounds": "rounds 1 to 3", "url": "https://jceceb.jharkhand.gov.in"},
]
COURSE = {"M.B.B.S.": "MBBS", "B.D.S.": "BDS", "MBBS": "MBBS", "BDS": "BDS"}


def fetch(folder):
    import requests
    from bs4 import BeautifulSoup
    for name, url in FILES.items():
        r = requests.get(url, timeout=120)
        r.raise_for_status()
        (Path(folder) / f"{name}.pdf").write_bytes(r.content)
    web = requests.Session()
    page = BeautifulSoup(web.get(MP + "/Portal/Services/DMEMP/DMEUG/Profile/ProfileLoginHome.aspx", timeout=60).text, "html.parser")
    for a in page.select("a[href]"):
        t = a.get_text()
        if re.search(r"Opening Closing|First Round Allotment List", t):
            name = "first" if "First" in t else "second" if "Second" in t else "mopup"
            (Path(folder) / f"mp_2026_{name}.pdf").write_bytes(web.get(MP + a["href"], timeout=180).content)
            print(name, t.strip())


def rows(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for t in page.extract_tables():
                for r in t:
                    yield [re.sub(r"\s+", " ", c or "").strip() for c in r]


def bihar(folder, files=("bihar_2026_1", "bihar_2026_2", "bihar_2026_3")):
    for f in files:
        for r in rows(Path(folder) / f"{f}.pdf"):
            if len(r) == 10 and r[5].isdigit() and r[1].upper() in COURSE and r[2] in ("General", "Female") and r[3] in ("UR", "EWS", "BC", "EBC", "SC", "ST"):
                yield r[0], "", COURSE[r[1].upper()], "OPEN" if r[3] == "UR" else r[3], "F" if r[2] == "Female" else "N", int(r[5])


def mp(folder):
    for f in ("first", "second", "mopup"):
        for r in rows(Path(folder) / f"mp_2026_{f}.pdf"):
            if len(r) == 13 and r[0].isdigit():
                name, kind, course, seat, home, rank = r[11], r[9], r[10], r[12], r[7], r[3]
            elif len(r) == 12 and r[0].isdigit():
                name, kind, course, seat, home, rank = r[2], r[1], r[3], r[8], r[10], r[5]
            else:
                continue
            m = re.fullmatch(r"(UR|OBC|SC|ST|EWS)/X/(OP|F)", seat)
            if m and home == "YES" and rank.isdigit() and course in COURSE:
                yield name, "G" if kind == "GOVT" else "P", COURSE[course], {"UR": "OPEN", "OBC": "OBC-NCL"}.get(m[1], m[1]), "F" if m[2] == "F" else "N", int(rank)


def haryana(folder):
    """OSC and SC DEPRIVED are Haryana's two lists of Scheduled Castes, BCA and BCB its two of Backward Classes. MGT = management seats."""
    cats = {"OPEN CAT": "OPEN", "EWS": "EWS", "BCA": "BC-A", "BCB": "BC-B", "OSC": "SC (OSC)", "SC DEPRIVED": "SC (DSC)", "MGT": "MGT"}
    for n in (1, 2, 3):
        for r in rows(Path(folder) / f"haryana_2026_{n}.pdf"):
            if len(r) not in (9, 13) or not r[1].isdigit() or "Allotted" not in r[-1]:
                continue
            name, course, cat = (r[7], r[6], r[5]) if len(r) == 9 else (r[9], r[10], r[11])
            course = COURSE.get(course.replace(" ", "").upper())
            if course and cat in cats:
                yield name, "", course, cats[cat], "N", int(r[1])


# the lists print whole addresses
JHARKHAND = {
    "Awadh": "Awadh Dental College & Hospital, Jamshedpur", "Birsa": "Birsa Institute of Medical Sciences & Research, Khunti", "Dental": "Dental Institute, RIMS, Ranchi",
    "Hazaribagh": "Hazaribagh College of Dental Sciences & Hospital", "Laxmi": "Laxmi Chandravansi Medical College & Hospital, Palamu", "Mahatma": "Mahatma Gandhi Memorial Medical College, Jamshedpur",
    "Manipal": "Manipal Tata Medical College, Jamshedpur", "Medini": "Medinirai Medical College, Palamu", "Netaji": "Netaji Subhas Medical College and Hospital, Jamshedpur",
    "Phulo": "Phulo Jhano Medical College, Dumka", "Rajendra": "Rajendra Institute of Medical Sciences (RIMS), Ranchi", "Shaheed": "Shaheed Nirmal Mahto Medical College, Dhanbad",
    "Sheikh": "Sheikh Bhikhari Medical College & Hospital, Hazaribagh", "Sido": "Sido Kanhu Medical College & Hospital, Dumka", "Vananchal": "Vananchal Dental College and Hospital, Garhwa",
}


def jharkhand(folder):
    table = lambda n: rows(Path(folder) / f"jharkhand_2026_{n}.pdf")
    head, air = None, {}
    for r in table("merit"):
        if "App. No." in r:
            a, b = r.index("App. No."), next(i for i, c in enumerate(r) if "All India Rank" in c)
            head = r
        elif head and r[b].isdigit():
            air[r[a]] = int(r[b])
    cats = {"UR": "OPEN", "EWS": "EWS", "BC-I": "BC-I", "BC-II": "BC-II", "SC": "SC", "ST": "ST"}
    lost = 0
    for n in (1, 2, 3):
        for r in table(n):
            if "App. No." in r:
                a, i, c, q = r.index("App. No."), r.index("Allotted Institute"), r.index("Allotted Course"), next(k for k, x in enumerate(r) if x.startswith("Seat Opted"))
            elif r[0].isdigit() and r[c].upper() in COURSE and r[q] in cats:
                if r[a] in air:
                    yield next((v for k, v in JHARKHAND.items() if r[i].lower().startswith(k.lower())), r[i]), "", COURSE[r[c].upper()], cats[r[q]], "N", air[r[a]]
                else:
                    lost += 1
    print("Jharkhand: rows without an all-India rank in the merit list:", lost)


def key(name):
    return re.sub(r"[^A-Z0-9]", "", name.upper())


def nice(name):
    name = re.sub(r"\s*,\s*", ", ", name)
    keep = {"ESIC", "LNCT", "RKDF", "RDJM", "MGMMC"}
    words = {"AND", "OF", "THE", "WITH"}
    return re.sub(r"[A-Z]{4,}|(?<![A-Z.(])(?:AND|OF|THE|RAM|SRI|HOS)(?![A-Z.])", lambda m: m[0].lower() if m[0] in words else m[0] if m[0] in keep else "Hospital" if m[0] == "HOS" else m[0].capitalize(), name)


def groups(it):
    got, names = {}, {}
    for name, kind, course, cat, pool, rank in it:
        k = (names.setdefault(key(name), (name, kind)), course, cat, pool)
        got[k] = max(rank, got.get(k, 0))
    return got


def build(folder):
    inst, out = {}, []
    for s, src in enumerate(SOURCES):
        got = groups(globals()[src["id"]](folder))
        for ((name, kind), course, cat, pool), rank in sorted(got.items()):
            out.append([s, inst.setdefault((nice(name), kind), len(inst)), course, cat, pool, rank])
        print(src["id"], len(got), "seat groups,", len({k[0] for k in got}), "colleges")
    OUT.write_text(json.dumps({"sources": SOURCES, "institutes": [list(k) for k in inst], "rows": out}, ensure_ascii=False, separators=(",", ":")))
    print(OUT.stat().st_size // 1024, "KB")
    for k in inst:
        print("  ", *k)


def check(folder):
    random.seed(1)
    flat = lambda g: {(key(k[0][0]),) + k[1:]: v for k, v in g.items()}
    old = flat(groups(bihar(folder, ("bihar_2025_12",))))
    new = flat(groups(bihar(folder)))
    same, t = old.keys() & new.keys(), {}
    for k in same:
        for _ in range(50):
            r = int(old[k] * math.exp(random.uniform(-0.7, 0.3)))
            label = "clear" if r <= 0.85 * old[k] else "inside" if r <= old[k] else "near" if r <= 1.1 * old[k] else None
            if label:
                n = t.setdefault(label, [0, 0]); n[0] += 1; n[1] += r <= new[k]
    print(len(same), "groups in both years", {k: f"{v[1] / v[0]:.0%}" for k, v in t.items()})


if __name__ == "__main__":
    {"fetch": fetch, "build": build, "check": check}[sys.argv[1]](sys.argv[2])
