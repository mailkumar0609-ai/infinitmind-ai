"""JoSAA closing ranks for the JEE college page.

  python scripts/extract/josaa_ranks.py fetch <folder>   official form → one CSV per year (final round)
  python scripts/extract/josaa_ranks.py build <folder>   CSVs → data/processed/josaa_closing.json
  python scripts/extract/josaa_ranks.py check <folder>   how often the chance labels were right in the newest year

Source: https://josaa.admissions.nic.in (Opening and Closing Ranks: current year, and previous years' archive).
Each year: add (year, final round) to ROUNDS. Left out: preparatory ranks ("123P") and rows without a whole-number
closing rank. B.Arch and B.Planning outside the IITs use their own rank lists (JEE Main Paper 2A and 2B): the page
compares them only with that rank (src/lib/admissions/josaa.ts rankListOf).
"""
import csv, json, math, random, re, sys, time
from pathlib import Path

ROUNDS = [(2026, 5), (2025, 6), (2024, 5)]  # newest first; the page uses the first two, `check` uses all three
CURRENT = 2026  # the year on the "current" form; older ones come from the archive form
OUT = Path(__file__).resolve().parents[2] / "data/processed/josaa_closing.json"
BASE = "https://josaa.admissions.nic.in/applicant/"
P = "ctl00$ContentPlaceHolder1$"

# Institutes with a home-state quota → the state (JoSAA: state of eligibility = where Class 12 was passed)
HOME = {
    "Assam University, Silchar": "Assam", "Birla Institute of Technology, Deoghar Off-Campus": "Jharkhand",
    "Birla Institute of Technology, Patna Off-Campus": "Bihar", "Dr. B R Ambedkar National Institute of Technology, Jalandhar": "Punjab",
    "Ghani Khan Choudhary Institute of Engineering and Technology, Malda, West Bengal": "West Bengal",
    "Indian Institute of Engineering Science and Technology, Shibpur": "West Bengal",
    "Institute of Chemical Technology, Mumbai: Indian Oil Odisha Campus, Bhubaneswar": "Odisha",
    "Islamic University of Science and Technology Kashmir": "Jammu and Kashmir", "Malaviya National Institute of Technology Jaipur": "Rajasthan",
    "Maulana Azad National Institute of Technology Bhopal": "Madhya Pradesh", "Motilal Nehru National Institute of Technology Allahabad": "Uttar Pradesh",
    "National Institute of Technology Agartala": "Tripura", "National Institute of Technology Arunachal Pradesh": "Arunachal Pradesh",
    "National Institute of Technology Calicut": "Kerala", "National Institute of Technology Delhi": "Delhi",
    "National Institute of Technology Durgapur": "West Bengal", "National Institute of Technology Goa": "Goa",
    "National Institute of Technology Hamirpur": "Himachal Pradesh", "National Institute of Technology Karnataka, Surathkal": "Karnataka",
    "National Institute of Technology Meghalaya": "Meghalaya", "National Institute of Technology Nagaland": "Nagaland",
    "National Institute of Technology Patna": "Bihar", "National Institute of Technology Puducherry": "Puducherry",
    "National Institute of Technology Raipur": "Chhattisgarh", "National Institute of Technology Sikkim": "Sikkim",
    "National Institute of Technology, Andhra Pradesh": "Andhra Pradesh", "National Institute of Technology, Jamshedpur": "Jharkhand",
    "National Institute of Technology, Kurukshetra": "Haryana", "National Institute of Technology, Manipur": "Manipur",
    "National Institute of Technology, Mizoram": "Mizoram", "National Institute of Technology, Rourkela": "Odisha",
    "National Institute of Technology, Silchar": "Assam", "National Institute of Technology, Srinagar": "Jammu and Kashmir",
    "National Institute of Technology, Tiruchirappalli": "Tamil Nadu", "National Institute of Technology, Uttarakhand": "Uttarakhand",
    "National Institute of Technology, Warangal": "Telangana", "Puducherry Technological University, Puducherry": "Puducherry",
    "Punjab Engineering College, Chandigarh": "Chandigarh", "Sardar Vallabhbhai National Institute of Technology, Surat": "Gujarat",
    "Visvesvaraya National Institute of Technology, Nagpur": "Maharashtra",
}


def kind(name):
    if re.match(r"Indian Institute of (Technology|Science, Bangalore)", name):
        return "IIT"  # filled by JEE Advanced rank (IISc's B.Tech too)
    if "National Institute of Technology" in name or "Engineering Science and Technology, Shibpur" in name:
        return "NIT"
    if re.search(r"Institute of Information Technology", name, re.I):
        return "IIIT"
    return "GFTI"


def rank_list(name, prog):
    if kind(name) == "IIT":
        return "Advanced"
    return "Paper 2A" if "Bachelor of Architecture" in prog else "Paper 2B" if "Bachelor of Planning" in prog else "Main"


def fetch(folder):
    import requests
    from bs4 import BeautifulSoup

    def form(html):
        s = BeautifulSoup(html, "html.parser")
        return s, {i["name"]: i.get("value", "") for i in s.select("input[type=hidden]") if i.get("name")}

    for year, rnd in ROUNDS:
        cur = year == CURRENT
        url = BASE + ("SeatAllotmentResult/CurrentORCR.aspx" if cur else "seatmatrix/openingclosingrankarchieve.aspx")
        web, chosen = requests.Session(), {}
        chain = ([] if cur else [("ddlYear", str(year))]) + [("ddlroundno", str(rnd)), ("ddlInstype", "ALL"), ("ddlInstitute", "ALL"), ("ddlBranch", "ALL"), ("ddlSeattype" if cur else "ddlSeatType", "ALL")]
        s, d = form(web.get(url, timeout=60).text)
        for n, (k, v) in enumerate(chain):
            if v not in [o.get("value") for o in s.select(f'select[name="{P + k}"] option')]:
                raise SystemExit(f"{year}: the form has no {k} = {v}")
            chosen[P + k] = v
            d.update(chosen)
            last = n == len(chain) - 1
            d["__EVENTTARGET"] = "" if last else P + k
            if last:
                d[P + "btnSubmit"] = "Submit"
            time.sleep(1)
            r = web.post(url, data=d, timeout=300)
            r.raise_for_status()
            s, d = form(r.text)
        table = max(s.select("table"), key=lambda t: len(t.select("tr")))
        rows = [[re.sub(r"\s+", " ", c.get_text()).strip() for c in tr.select("th,td")] for tr in table.select("tr")]
        with open(Path(folder) / f"orcr_{year}.csv", "w", newline="") as f:
            csv.writer(f).writerows(rows)
        print(year, "round", rnd, len(rows) - 1, "rows")


def load(folder, year):
    out = {}
    for x in csv.DictReader(open(Path(folder) / f"orcr_{year}.csv")):
        prog = x["Academic Program Name"]
        if not x["Closing Rank"].isdigit():
            continue
        out[(x["Institute"], prog, x["Quota"], x["Seat Type"], "F" if x["Gender"].startswith("Female") else "N")] = int(x["Closing Rank"])
    return out


def build(folder):
    (y1, r1), (y2, r2) = ROUNDS[:2]
    new, old = load(folder, y1), load(folder, y2)
    unknown = {k[0] for k in new if k[2] not in ("AI", "OS")} - HOME.keys()
    unknown |= {k[0] for k in new if k[2] == "OS"} - HOME.keys()
    if unknown:
        raise SystemExit(f"home state missing for: {sorted(unknown)}")
    inst, prog = sorted({k[0] for k in new}), sorted({k[1] for k in new})
    ii, pi = {n: i for i, n in enumerate(inst)}, {n: i for i, n in enumerate(prog)}
    rows = [[ii[k[0]], pi[k[1]], k[2], k[3], k[4], c, old.get(k)] for k, c in sorted(new.items())]
    data = {
        "source": BASE + "SeatAllotmentResult/CurrentORCR.aspx",
        "years": [{"year": y1, "round": r1}, {"year": y2, "round": r2}],
        "institutes": [[n, kind(n), HOME.get(n)] for n in inst], "programs": prog, "rows": rows,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(len(rows), "seat groups,", len(inst), "institutes,", OUT.stat().st_size // 1024, "KB")


def check(folder):
    """The labels of src/lib/admissions/josaa.ts, given the two older years, against the newest year (ordinary seats, ranks near the cut-off)."""
    y, a, b = (load(folder, r[0]) for r in ROUNDS)
    random.seed(1)
    t = {}
    for k, real in y.items():
        if "(PwD)" in k[3] or k not in a:
            continue
        lo, hi = min(a[k], b.get(k, a[k])), max(a[k], b.get(k, a[k]))
        for _ in range(20):
            r = max(1, int(a[k] * math.exp(random.uniform(-0.7, 0.7))))
            label = "high" if r <= 0.85 * lo else "good" if r <= lo else "maybe" if r <= hi else "low" if r <= 1.1 * hi else "none"
            n = t.setdefault((rank_list(k[0], k[1]), label), [0, 0])
            n[0] += 1
            n[1] += r <= real
    for k in sorted(t):
        print(k[0], k[1], t[k][0], f"{t[k][1] / t[k][0]:.0%}")


if __name__ == "__main__":
    {"fetch": fetch, "build": build, "check": check}[sys.argv[1]](sys.argv[2])
