"""Closing ranks of the CSAB special rounds and of state counsellings that publish them, for the JEE college page.

  python scripts/extract/state_ranks.py fetch <folder>   official files → <folder>
  python scripts/extract/state_ranks.py build <folder>   → data/processed/state_closing.json
  python scripts/extract/state_ranks.py check <folder>   last year's closing ranks tested on this year (CSAB, Delhi, MP, Chandigarh, Maharashtra)

Every list here except Bihar's is on the JEE Main common rank (CRL), for every category; the official files say so
(Delhi: "Based on JEE(Main) - All India Over All Rank", MP: "Based on JEE Main Common Merit Rank") or the numbers show it.
Bihar (UGEAC) has its own merit rank, and a category rank for reserved seats.
Left out: PwD, defence, sports, NCC, single-girl, tuition-fee-waiver, Kashmiri-migrant and DASA seats, IIIT-Delhi's
bonus-point list, and MP seats after conversion. Cells that overlap in a PDF are read in writing order; what still does
not fit the pattern is dropped and counted.
"""
import csv, json, math, random, re, sys, time, unicodedata
from pathlib import Path
from josaa_ranks import HOME

OUT = Path(__file__).resolve().parents[2] / "data/processed/state_closing.json"
NOW, BEFORE = 2026, 2025
CSAB = "https://admissions.nic.in/csabspl/Applicant/seatallotmentresult/"
JAC = "https://cdnbbsr.s3waas.gov.in/s3e45823afe1e5120cec11fc4c379a0c67/uploads/"
UPTAC = "https://uptac.samarth.edu.in/index.php/cut-off-matrix/index"
MP = "https://dte.mponline.gov.in/Portal/Services/OnlineCounselling/NW/Utilities/Citizen/CutOffList.aspx"
FILES = {
    "dtu_2026": JAC + "2026/07/20260715952726882.pdf", "nsut_2026": JAC + "2026/07/202607151464672174.pdf",
    "igdtuw_2026": JAC + "2026/07/20260715741279300.pdf", "dseu_2026": JAC + "2026/07/20260715819491161.pdf",
    "iiitd_2026": JAC + "2026/07/202607161964653245.pdf",
    "dtu_2025": JAC + "2025/07/2025071619.pdf", "nsut_2025": JAC + "2025/07/2025071627.pdf", "igdtuw_2025": JAC + "2025/07/2025071699.pdf",
    "ojee_2025": "https://cdnbbsr.s3waas.gov.in/s36832a7b24bc06775d02b7406880b93fc/uploads/2026/05/202605181631301089.pdf",
    "bihar_2026": "https://bceceboard.bihar.gov.in/pdf_Web/UGEAC26_OCR_R2.pdf",
    **{f"jharkhand_2026_{n}": f"https://jceceb.jharkhand.gov.in/download/{k}.pdf" for n, k in (("merit", 2039), (1, 2040), (2, 2050), (3, 2064), (4, 2078))},
    **{f"maharashtra_2026_{n}": f"https://cappublicdocs2026.blob.core.windows.net/documents/2026ENGG_CAP{n}_AI_CutOff.pdf" for n in (1, 2, 3, 4)},
    "maharashtra_2026_names1": "https://cappublicdocs2026.blob.core.windows.net/documents/2026ENGG_CAP1_MH_CutOff_V1.pdf",
    "maharashtra_2026_names2": "https://cappublicdocs2026.blob.core.windows.net/documents/2026ENGG_CAP2_MH_CutOff.pdf",
    **{f"maharashtra_2025_{n}": f"https://fe2026.mahacet.org/2025/2025ENGG_CAP{n}_AI_CutOff.pdf" for n in (1, 2, 3, 4)},
}
SOURCES = [
    {"id": "csab", "state": None, "year": NOW, "round": "special round 2", "url": "https://csab.nic.in", "ranks": "crl"},
    {"id": "delhi", "state": "Delhi", "year": NOW, "round": "round 4", "url": "https://jacdelhi.admissions.nic.in", "ranks": "crl"},
    {"id": "mp", "state": "Madhya Pradesh", "year": NOW, "round": "round 2", "url": "https://dte.mponline.gov.in", "ranks": "crl"},
    {"id": "up", "state": "Uttar Pradesh", "year": NOW, "round": "rounds 1 to 4", "url": "https://uptac.samarth.edu.in", "ranks": "crl"},
    {"id": "chandigarh", "state": "Chandigarh", "year": NOW, "round": "rounds 1 to 3", "url": "https://jacchd.admissions.nic.in", "ranks": "crl"},
    {"id": "odisha", "state": "Odisha", "year": BEFORE, "round": "final", "url": "https://ojee.nic.in", "ranks": "crl"},
    {"id": "bihar", "state": "Bihar", "year": NOW, "round": "round 2", "url": "https://bceceboard.bihar.gov.in", "ranks": "own"},
    {"id": "jharkhand", "state": "Jharkhand", "year": NOW, "round": "rounds 1 to 4", "url": "https://jceceb.jharkhand.gov.in", "ranks": "crl"},
    {"id": "maharashtra", "state": "Maharashtra", "year": NOW, "round": "rounds 1 to 4", "url": "https://fe2026.mahacet.org", "ranks": "crl"},
]
# JEE Main 2025 had 14,75,103 candidates; higher numbers in Odisha's list belong to the Special OJEE list, used after JEE Main ranks ran out
JEE_LAST_2025 = 1_475_103
# students of JEE Main Paper 1 (NTA press releases; same numbers as src/config/jeeRank.ts)
JEE_CANDIDATES = {2026: 1_538_468, 2025: 1_475_103}


def fetch(folder):
    import requests
    from bs4 import BeautifulSoup

    def form(html):
        s = BeautifulSoup(html, "html.parser")
        return s, {i["name"]: i.get("value", "") for i in s.select("input[type=hidden]") if i.get("name")}

    folder = Path(folder)
    P = "ctl00$ContentPlaceHolder1$"
    for year in (NOW, BEFORE):
        url = CSAB + ("currentorcr.aspx" if year == NOW else "openingclosingrankarchieve.aspx")
        web, chosen = requests.Session(), {}
        s, d = form(web.get(url, timeout=60).text)
        steps = ([] if year == NOW else [("ddlYear", str(year))]) + [("ddlroundno", None), ("ddlInstype", "ALL"), ("ddlInstitute", "ALL"), ("ddlBranch", "ALL")]
        for n, (k, v) in enumerate(steps):
            v = v or s.select(f'select[name="{P + k}"] option')[-1]["value"]  # the last round
            chosen[P + k] = v
            d.update(chosen, __EVENTTARGET=P + k)
            if k == "ddlroundno":
                print("CSAB", year, "round", v)
            time.sleep(1)
            s, d = form(web.post(url, data=d, timeout=300).text)
        d.update(chosen, __EVENTTARGET="")
        d.update({x["name"]: "ALL" for x in s.select("select") if "eat" in x["name"].split("$")[-1]})
        d[P + "btnSubmit"] = "Submit"
        s, d = form(web.post(url, data=d, timeout=300).text)
        table = max(s.select("table"), key=lambda t: len(t.select("tr")))
        rows = [[re.sub(r"\s+", " ", c.get_text()).strip() for c in tr.select("th,td")] for tr in table.select("tr")]
        with open(folder / f"csab_{year}.csv", "w", newline="") as f:
            csv.writer(f).writerows(rows)
        print("CSAB", year, len(rows) - 1, "rows")
    for name, url in FILES.items():
        r = requests.get(url, timeout=120)
        r.raise_for_status()
        (folder / f"{name}.pdf").write_bytes(r.content)
    for year in (NOW, BEFORE):
        web = requests.Session()
        s, d = form(web.get(MP, timeout=60).text)
        same = lambda x: unicodedata.normalize("NFC", re.sub(r"\s+", " ", x).strip())
        link = next(a["href"] for a in s.select("a[href]") if same(a.get_text()) == same("बैचलर ऑफ़ टेक्नोलॉजी"))
        target = re.search(r"__doPostBack\('([^']+)'", link)[1]
        if year != NOW:  # the year buttons post back on their own
            d.update({"__EVENTTARGET": next(i["name"] for i in s.select("input[type=radio]")), "rblYear": str(year)})
            s, d = form(web.post(MP, data=d, timeout=60).text)
        d.update({"__EVENTTARGET": target, "rblYear": str(year)})
        s, _ = form(web.post(MP, data=d, timeout=60).text)
        links = [(a.get_text().strip(), a["href"]) for a in s.select("a[href]") if "CLOSING" in a.get_text().upper()]
        pick = [h for t, h in links if re.search(rf"SECOND ROUND.*{year}", t, re.I)]
        if not pick:
            print("MP", year, "no second-round file in", links)
            continue
        r = web.get(requests.compat.urljoin(MP, pick[0]), timeout=120)
        (folder / f"mp_{year}.pdf").write_bytes(r.content)
        print("MP", year, r.content[:4], len(r.content))


    # UPTAC: one table of 50 rows a page; JAC Chandigarh: one page for the year
    for year, rounds in ((NOW, (1, 2, 3, 4)),):  # the site shows no B.Tech ranks for 2025
        web = requests.Session()
        with open(folder / f"uptac_{year}.csv", "w", newline="") as f:
            out = csv.writer(f)
            out.writerow(["Round", "Institute", "Branch", "Category", "Seat Gender", "Exam", "Opening", "Closing", "Remark"])
            for n in rounds:
                page = seen = 0
                while True:
                    page += 1
                    q = {"per-page": 50, "page": page, "PrgAdmissionCutOffSeatsSearch[activity_id]": n, "PrgAdmissionCutOffSeatsSearch[parent_programme_id]": 5}
                    s = BeautifulSoup(web.get(UPTAC, params=q, timeout=90).text, "html.parser")
                    total = int((re.search(r"of ([\d,]+) records", s.get_text()) or [0, "0"])[1].replace(",", ""))
                    rows = [r for r in ([re.sub(r"\s+", " ", c.get_text()).strip() for c in tr.select("td")] for tr in s.select("table tr")) if len(r) == 13]
                    out.writerows([n, r[2], *r[4:10], r[12]] for r in rows)
                    seen += len(rows)
                    time.sleep(0.4)
                    if not rows or seen >= total:
                        print("UPTAC", year, "round", n, seen, "of", total)
                        break
    page = BeautifulSoup(requests.get("https://jacchd.admissions.nic.in/or-cr/", timeout=60).text, "html.parser")
    for year in (NOW, BEFORE):
        link = next(a["href"] for a in page.select("a[href*=orcrreport]") if str(year) in a.get_text())
        s = BeautifulSoup(requests.get(link, timeout=120).text, "html.parser")
        t = max(s.select("table"), key=lambda t: len(t.select("tr")))
        with open(folder / f"chd_{year}.csv", "w", newline="") as f:
            csv.writer(f).writerows([re.sub(r"\s+", " ", c.get_text()).strip() for c in tr.select("th,td")] for tr in t.select("tr"))


def tables(path):
    import pdfplumber
    with pdfplumber.open(path) as pdf:
        for n, page in enumerate(pdf.pages):
            for t in page.extract_tables({"text_use_text_flow": True}):
                yield n, [[re.sub(r"\s+", " ", c or "").strip() for c in r] for r in t]


def num(x):
    m = re.fullmatch(r"(\d+(?:\.\d+)?(?:e\+\d+)?)", x.strip())
    return round(float(m[1])) if m else None


CAT = {"GN": "OPEN", "EW": "EWS", "OB": "OBC-NCL", "BC": "OBC-NCL", "SC": "SC", "ST": "ST"}


def csab(folder, year):
    q = {"All India": "AI", "Other State": "OS", "Home State": "HS", "Jammu & Kashmir (UT)": "JK", "Ladakh (UT)": "LA", "Home State for Goa": "GO"}
    for x in csv.DictReader(open(Path(folder) / f"csab_{year}.csv")):
        c = num(x["Closing Rank"])
        quota = q.get(x["Quota"], x["Quota"])
        if c and "PwD" not in x["Seat Type"] and quota in q.values():
            yield x["Institute"], x["Academic Program Name"], quota, x["Seat Type"], "F" if x["Gender"].startswith("Female") else "N", c


DTU_SPLIT = [
    ("Analytics)", "Computer Science and Engineering (Data Science & Analytics)"), ("Computer Science and Engineering (Data Science &", "Computer Science and Engineering (Data Science & Analytics)"),
    ("Engineering", "Mechanical Engineering with specialization in Automotive Engineering"),
    ("Mechanical Engineering with specialization in Automotive", "Mechanical Engineering with specialization in Automotive Engineering"),
]
NSUT_NAMES = {
    "CSAI": "Computer Science and Engineering (Artificial Intelligence)", "CSE": "Computer Science and Engineering", "CSDS": "Computer Science and Engineering (Data Science)",
    "IT": "Information Technology", "ITNS": "Information Technology (Network and Information Security)", "MAC": "Mathematics and Computing",
    "ECE": "Electronics and Communication Engineering", "EVDT": "Electronics Engineering (VLSI Design and Technology)", "EE": "Electrical Engineering",
    "ICE": "Instrumentation and Control Engineering", "ME": "Mechanical Engineering", "BT": "Bio-Technology",
    "CSDA": "Computer Science and Engineering (Big Data Analytics), East Campus", "CIOT": "Computer Science and Engineering (Internet of Things), East Campus",
    "ECAM": "Electronics and Communication Engineering (Artificial Intelligence and Machine Learning), East Campus",
    "MEEV": "Mechanical Engineering (Electric Vehicles), West Campus", "CE": "Civil Engineering, West Campus", "GI": "Geoinformatics, West Campus",
    "B.Arch.": "Architecture (Bachelor of Architecture)",
}
IGDTUW_NAMES = {
    "CSE-AI": "Computer Science and Engineering (Artificial Intelligence)", "CSE": "Computer Science and Engineering", "CSE-CySec": "Computer Science and Engineering (Cyber Security)",
    "ECE-AI": "Electronics and Communication Engineering (Artificial Intelligence)", "ECE": "Electronics and Communication Engineering", "IT": "Information Technology",
    "AIML": "Artificial Intelligence and Machine Learning", "MAE": "Mechanical and Automation Engineering", "MAC": "Mathematics and Computing",
    "RAIE": "RAIE (code in the official list)", "DMAM": "DMAM (code in the official list)", "B.Arch (Paper 2)": "Architecture (Bachelor of Architecture)",
}
IIITD_NAMES = {
    "CSAM": "Computer Science and Applied Mathematics", "CSAI": "Computer Science and Artificial Intelligence", "CSB": "Computer Science and Biosciences",
    "CSD": "Computer Science and Design", "CSEcon": "Computer Science and Economics", "CSE": "Computer Science and Engineering",
    "CSSS": "Computer Science and Social Sciences", "EVE": "Electronics and VLSI Engineering", "ECE": "Electronics and Communications Engineering",
}


def delhi(folder, year):
    code = re.compile(r"(GN|EW|OB|SC|ST)G([NL])([DO])$")
    seen = {}

    def add(inst, branch, c, value, women=False):
        m, v = code.match(c), num(value)
        if m and v:
            seen.setdefault((inst, branch, "HS" if m[3] == "D" else "OS", CAT[m[1]], "F" if women or m[2] == "L" else "N"), v)

    for name, inst in [("dtu", "Delhi Technological University (DTU)"), ("nsut", "Netaji Subhas University of Technology (NSUT)")]:
        for _, t in tables(Path(folder) / f"{name}_{year}.pdf"):
            head = None
            for r in t:
                cells = [c for c in r]
                if any(code.match(c) for c in cells):
                    head = [(i, c) for i, c in enumerate(cells) if re.fullmatch(r"[A-Z]{5}|KM", c)]
                    continue
                texts = [c for c in cells if re.search(r"[A-Za-z]{2}", c) and not num(c) and "(" != c]
                if not head or not texts:
                    continue
                key = texts[0].replace("*", "").strip()
                if name == "nsut":
                    key = "B.Arch." if ".Arch" in "".join(cells[:3]) else key  # this name is spread over three cells
                    if key not in NSUT_NAMES:
                        continue
                    branch = NSUT_NAMES[key]
                else:
                    # long names are split over two lines, and the second line has no name of its own
                    branch = next((full for part, full in DTU_SPLIT if key == part or key.startswith(part + " (Data")), key)
                # the ruled cells of one row can sit one column beside the header's: take the nearest header
                for i, c in enumerate(cells):
                    if num(c) and i > 3 - 3 * (name == "nsut"):
                        near = min(head, key=lambda h: abs(h[0] - i))
                        if abs(near[0] - i) <= 1:
                            add(inst, branch, near[1], c)
    for _, t in tables(Path(folder) / f"igdtuw_{year}.pdf"):
        head = next((r for r in t if r[0].startswith("Category")), None)
        for r in t if head else []:
            for h, c in zip(head[1:], r[1:]):
                add("Indira Gandhi Delhi Technical University for Women (IGDTUW)", IGDTUW_NAMES.get(h, h), r[0], c, women=True)
    if year == NOW:
        rows = [r for _, t in tables(Path(folder) / f"dseu_{year}.pdf") for r in t]
        import subprocess
        text = subprocess.run(["pdftotext", "-layout", str(Path(folder) / f"dseu_{year}.pdf"), "-"], capture_output=True, text=True).stdout
        names = {m[1]: f"{m[2].replace('Artifical', 'Artificial')} ({m[3].replace('DSEU ', '').strip()})" for m in re.finditer(r"^\s*([A-Z]+-[A-Z]\d\d)\s{3,}(\S.*?)\s{3,}(\S.*?)\s*$", text, re.M) if not m[2][0].isdigit()}
        head = None
        for r in rows:
            if any(code.match(c) for c in r):
                head = r
            elif head and r[0] in names:
                for h, c in zip(head, r):
                    add("Delhi Skill and Entrepreneurship University (DSEU)", names[r[0]], h, c)
        # IIIT-Delhi: the list without bonus points (second table); columns are pairs "JEE rank, IIITD rank"
        t = [t for n, t in tables(Path(folder) / f"iiitd_{year}.pdf") if n == 1][0]
        for r in t[2:]:
            m = re.match(r"(GN|EW|BC|SC|ST)GN(D|OD)$", r[0])
            for h, c in zip(t[0], r):
                if m and h in IIITD_NAMES and num(c):
                    seen[("Indraprastha Institute of Information Technology Delhi (IIIT-Delhi)", IIITD_NAMES[h], "HS" if m[2] == "D" else "OS", CAT[m[1]], "N")] = num(c)
    for (i, b, q, c, p), v in seen.items():
        yield i, b, q, c, p, v


MP_BRANCH = {
    "CSE": "Computer Science and Engineering", "MECH": "Mechanical Engineering", "CE": "Civil Engineering", "EC": "Electronics and Communication Engineering",
    "IT": "Information Technology", "EE": "Electrical Engineering", "ELECT ELEX": "Electrical and Electronics Engineering", "CHEM": "Chemical Engineering",
    "AIML": "Artificial Intelligence and Machine Learning", "CSIT": "Computer Science and Information Technology", "AUTO": "Automobile Engineering",
    "MINING": "Mining Engineering", "AI": "Artificial Intelligence", "MAC": "Mathematics and Computing", "CSBS": "Computer Science and Business Systems",
    "CSEIML": "CSE (Artificial Intelligence and Machine Learning)", "CSEDS": "CSE (Data Science)", "CSECS": "CSE (Cyber Security)", "CSEIOT": "CSE (Internet of Things)",
    "CSEAI": "CSE (Artificial Intelligence)", "CSD": "Computer Science and Design",
}


def mp(folder, year):
    for _, t in tables(Path(folder) / f"mp_{year}.pdf"):
        for r in t:
            # 2025 has one more column (the student's own category); the seat's category is always third from the end
            m = re.fullmatch(r"(?:(UR|OBC|SC|ST)/X/(OP|F)|(EWS))", r[-3]) if len(r) in (11, 12) else None
            if not m or not r[0].isdigit() or r[3] != "N" or not num(r[7]):
                continue
            cat = {"UR": "OPEN", "OBC": "OBC-NCL"}.get(m[1], m[1] or "EWS")
            # "AI" rows are the all-India seats; the others are read as seats for students of the state
            branch = MP_BRANCH.get(r[4], r[4] if " " in r[4] else f"{r[4]} (code in the official list)")
            yield re.sub(r"\s*\((19|20)\d\d\)", "", r[1]), branch, "AI" if r[-2] == "AI" else "HS", cat, "F" if m[2] == "F" else "N", num(r[7])


def up(folder, year):
    """NO = no sub-category, GL = girls. Defence, freedom-fighter, disability and fee-waiver seats are left out. The list does not
    say which seats students of other states may take, so all are read as state seats."""
    for x in csv.DictReader(open(Path(folder) / f"uptac_{year}.csv")):
        m, c = re.fullmatch(r"(OP|EWS|BC|SC|ST)(NO|GL)", x["Category"]), num(x["Closing"])
        if m and c and x["Exam"] == "JEE-MAIN":
            branch = re.sub(r"\s*\((?:Shift I+|[^()]*SF[^()]*)\)", "", x["Branch"]).strip()
            cat = {"OP": "OPEN", "BC": "OBC-NCL"}.get(m[1], m[1])
            yield re.sub(r"\s*,[\s,]*", ", ", nice(x["Institute"])).replace("'S", "'s").replace(" RAM ", " Ram "), branch, "HS", cat, "F" if m[2] == "GL" or x["Seat Gender"].upper().startswith("WOM") else "N", c


def chandigarh(folder, year):
    """Panjab University's own "BC" seats, and its many small quotas, are left out."""
    cats = {"OPEN": "OPEN", "OPEN EWS": "EWS", "SC": "SC", "ST": "ST", "OBC for CCET/CCA": "OBC-NCL"}
    for x in csv.DictReader(open(Path(folder) / f"chd_{year}.csv")):
        c = num(x["Closing Rank"])
        if c and x["Round"] in ("Round 1", "Round 2", "Round 3") and x["Category"] in cats and "TFW" not in x["Program"]:
            prog = "Architecture (Bachelor of Architecture)" if "Architecture" in x["Program"] else x["Program"].replace("B.E. in ", "")
            yield x["Institute"], prog, {"All India": "AI", "Home State": "HS", "Other State": "OS"}[x["Quota"]], cats[x["Category"]], "N", c


def odisha(folder, year):
    bad = 0
    for _, t in tables(Path(folder) / f"ojee_{year}.pdf"):
        for r in t:
            if len(r) != 9 or not num(r[5]) or r[8] != "NO" or r[6] not in ("HS", "OS", "AI"):
                continue
            line = re.sub(r"\s+", " ", " ".join(r[1:4]))
            m = re.fullmatch(r"(.+?) ?(General|SC|ST|EW|EWS) ?(Gender Neutral|Female Only)", line)
            if not m:
                bad += 1
                continue
            cat = {"OP": "OPEN", "EW": "EWS"}.get(r[7], r[7])
            yield r[0], m[1].strip(), r[6], cat, "F" if m[3][0] == "F" else "N", 0 if num(r[5]) > JEE_LAST_2025 else num(r[5])
    print("Odisha: rows dropped because their cells overlap:", bad)


def nice(name):
    """CAPITALS → normal writing; short codes and initials stay."""
    name = name.replace("ARTIFICAL", "ARTIFICIAL").replace("COMPUTER SC. &", "COMPUTER SCIENCE &").replace("ELECTRO & COMM", "ELECTRONICS & COMM").replace("ELECTRO AND COMM", "ELECTRONICS AND COMM")
    name = re.sub(r"\bENGG\b\.?", "ENGINEERING", name)
    return re.sub(r"[A-Z]{4,}|(?<![A-Z.(])(?:AND|OF|TECH|SC|THE)(?![A-Z.])", lambda m: m[0].lower() if m[0] in ("AND", "OF", "WITH") else m[0] if m[0] == "VLSI" else m[0].capitalize(), name)


def bihar(folder, year):
    bad = 0
    for _, t in tables(Path(folder) / f"bihar_{year}.pdf"):
        for r in t:
            c = num(r[5] or r[7]) if len(r) == 8 else None
            if not c:
                continue
            line = re.sub(r"M ACHINE LEAR (General|Female) NING\)", r"MACHINE LEARNING) \1", " ".join(r[1:4]))
            m = re.fullmatch(r"(.+?) ?(General|Female) ?((?:E-)?[A-Z]+)", line)
            if not m:
                bad += 1
            elif m[3] in ("UR", "EWS", "BC", "EBC", "SC", "ST"):
                inst, branch = r[0], re.sub(r"\s+", " ", m[1])
                if branch.startswith("ARARIA "):  # the college's name runs into the next cell
                    inst, branch = f"{inst} ARARIA", branch[7:]
                yield nice(inst), nice(branch), "HS", "OPEN" if m[3] == "UR" else m[3], "F" if m[2] == "Female" else "N", c
    print("Bihar: rows dropped because their cells overlap:", bad)


# the lists print whole addresses, and spell one college in several ways
JHARKHAND = {
    "B. A. College": "B.A. College of Engineering and Technology, Jamshedpur", "B.I.T. Sindri": "BIT Sindri, Dhanbad (government)",
    "Cambridge": "Cambridge Institute of Technology, Tatisilwai, Ranchi", "Chaibasa": "Chaibasa Engineering College (PPP, Techno India)",
    "DAV": "DAV Institute of Engineering & Technology, Daltonganj, Palamu", "DUMKA": "Dumka Engineering College (PPP, Techno India)",
    "GOVERNMENT ENGINEERING COLLEGE, BOKARO": "Government Engineering College, Bokaro", "Government Engineering College Bokaro": "Government Engineering College, Bokaro",
    "Government Engineering College Godda": "Government Engineering College, Godda", "Government Engineering College, Godda": "Government Engineering College, Godda",
    "Government Engineering College, Palamu": "Government Engineering College, Palamu", "Guru Govind": "Guru Gobind Singh Educational Society's Technical Campus, Bokaro",
    "HITM": "Haider Institute of Technology and Management, Ranchi", "Haider": "Haider Institute of Technology and Management, Ranchi",
    "K K": "K K College of Engineering & Management, Dhanbad", "NILAI": "Nilai Educational Trust's Group of Institutions, Ranchi",
    "Pemiya": "Pemiya Rishikesh Institute of Technology, Dhanbad", "R.V.S.": "R.V.S. College of Engineering & Technology, Jamshedpur",
    "RAMGARH": "Ramgarh Engineering College (PPP, Techno India)", "RTC": "RTC Institute of Technology, Ormanjhi, Ranchi",
    "Ramgovind": "Ramgovind Institute of Technology, Koderma", "Subhash": "Subhash Institute of Technology, Giridih",
    "University College": "University College of Engineering & Technology, Vinoba Bhave University, Hazaribag",
}


def jharkhand(folder, year):
    """Lists of students: only the highest rank of each seat group is kept, never a name, a number or a date of birth. The lists print the
    state's own merit rank (CML); the JEE Main common rank of the same application comes from the state's merit list."""
    import pdfplumber

    def lines(n):
        with pdfplumber.open(Path(folder) / f"jharkhand_{year}_{n}.pdf") as pdf:
            for page in pdf.pages:
                for t in page.extract_tables():
                    for r in t:
                        yield [re.sub(r"\s+", " ", c or "").strip() for c in r]

    at = lambda r, *names: next(i for i, c in enumerate(r) if c.startswith(names))
    crl, a = {}, None
    for r in lines("merit"):
        if r[0].startswith("Sl."):
            a, b = at(r, "App. No"), next(i for i, c in enumerate(r) if "AIR Common Rank" in c)
        elif a is not None and r[b].isdigit():
            crl[r[a]] = int(r[b])
    cats, lost = {"UR": "OPEN", "EWS": "EWS", "BC-I": "BC-I", "BC-II": "BC-II", "SC": "SC", "ST": "ST"}, 0
    for n in (1, 2, 3, 4):
        for r in lines(n):
            if r[0].startswith("Sl."):
                a, i, c, q = at(r, "App. N"), at(r, "Allotted Inst"), at(r, "Allotted Cou"), at(r, "Seat Opted")
            elif r[0].isdigit() and r[q] in cats and r[i] and r[c]:
                if r[a] in crl:
                    yield next(v for k, v in JHARKHAND.items() if r[i].startswith(k)), r[c].replace("C.S.E", "CSE").replace("( ", "("), "HS", cats[r[q]], "N", crl[r[a]]
                else:
                    lost += 1
    print("Jharkhand: rows without a JEE Main rank in the merit list:", lost)


def maharashtra(folder, year):
    """All-India seats. The list prints the JEE Main percentile of the last student, turned into a rank by NTA's own formula, so these ranks
    are approximate. Seats go to JEE Main students first; a seat that went to an MHT-CET student was open to every JEE Main rank."""
    import pdfplumber, subprocess
    names, close, full = {}, {}, {}
    for n in (1, 2):  # the lists of the state's own seats print every branch name in full, under the same code
        text = subprocess.run(["pdftotext", "-layout", str(Path(folder) / f"maharashtra_{NOW}_names{n}.pdf"), "-"], capture_output=True, text=True, check=True).stdout
        full.update({m[1]: re.sub(r"\s+", " ", m[2]).strip() for m in re.finditer(r"^ *(\d{10}) - (.+)$", text, re.M)})
    for n in (1, 2, 3, 4):
        with pdfplumber.open(Path(folder) / f"maharashtra_{year}_{n}.pdf") as pdf:
            for page in pdf.pages:
                for t in page.extract_tables():
                    for r in t:
                        r = [re.sub(r"\s+", " ", c or "").strip() for c in r]
                        m = re.fullmatch(r"\d+ \(([\d.]+)\)", r[1]) if len(r) == 8 else None
                        if not m or not r[6].startswith("AI to AI") or r[5].startswith("NEET"):
                            continue
                        if r[4]:  # a long college name can run into the next cell: the code finds the clean one
                            names.setdefault(r[2], {}).setdefault((re.sub(r"^\d+ - ", "", r[3]), r[4]), 0)
                            names[r[2]][(re.sub(r"^\d+ - ", "", r[3]), r[4])] += 1
                        rank = 0 if r[5].startswith("MHT-CET") else round((100 - float(m[1])) / 100 * JEE_CANDIDATES[year]) + 1
                        close[r[2]] = 0 if rank == 0 or close.get(r[2]) == 0 else max(rank, close.get(r[2], 0))
    print("Maharashtra: seats dropped because no clean name was found:", len(close.keys() - names.keys()))
    cut = 0
    for code, rank in close.items():
        if code in names:
            inst, prog = max(names[code], key=lambda k: names[code][k])
            prog = full.get(code, prog)
            if prog.count("(") != prog.count(")"):
                cut += 1
                continue
            yield inst, re.sub(r"\bEngg\b\.?", "Engineering", nice(re.sub(r"(?<=\w)\(", " (", prog).replace("( ", "("))), "AI", "OPEN", "N", rank
    print("Maharashtra: seats dropped because the branch name is cut off:", cut)


def build(folder):
    rows, inst, prog = [], {}, {}
    for s, src in enumerate(SOURCES):
        got = {}
        for i, p, q, c, pool, v in globals()[src["id"]](folder, src["year"]):
            got[(i, p, q, c, pool)] = max(v, got.get((i, p, q, c, pool), 0)) if v else 0
        if src["id"] == "csab":
            missing = {k[0] for k in got if k[2] != "AI"} - HOME.keys()
            if missing:
                raise SystemExit(f"home state missing for: {sorted(missing)}")
        for (i, p, q, c, pool), v in sorted(got.items()):
            home = HOME.get(i) if src["id"] == "csab" else src["state"]
            ii = inst.setdefault((i, home), len(inst))
            rows.append([s, ii, prog.setdefault(p, len(prog)), q, c, pool, v])
        print(src["id"], len(got), "seat groups,", len({k[0] for k in got}), "institutes")
    data = {"sources": SOURCES, "institutes": [list(k) for k in inst], "programs": list(prog), "rows": rows}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(OUT.stat().st_size // 1024, "KB")


def check(folder):
    random.seed(1)
    for name, f in [("csab", csab), ("delhi", delhi), ("mp", mp), ("chandigarh", chandigarh), ("maharashtra", maharashtra)]:
        try:
            old, new = {}, {}
            for year, got in ((BEFORE, old), (NOW, new)):
                for x in f(folder, year):  # some files have a row for every round
                    got[x[:5]] = max(x[5], got.get(x[:5], 0)) if x[5] else 0
        except FileNotFoundError:
            print(name, "no older file")
            continue
        t = {}
        for k in old.keys() & new.keys():
            for _ in range(20):
                r = max(1, int(old[k] * math.exp(random.uniform(-0.7, 0.7))))
                label = "1 inside by 15%" if r <= 0.85 * old[k] else "2 inside" if r <= old[k] else "3 just outside" if r <= 1.1 * old[k] else None
                if label:
                    n = t.setdefault(label, [0, 0])
                    n[0] += 1
                    n[1] += new[k] == 0 or r <= new[k]
        print(name, len(old.keys() & new.keys()), "groups in both years", {k: f"{v[1] / v[0]:.0%}" for k, v in sorted(t.items())})


if __name__ == "__main__":
    {"fetch": fetch, "build": build, "check": check}[sys.argv[1]](sys.argv[2])
