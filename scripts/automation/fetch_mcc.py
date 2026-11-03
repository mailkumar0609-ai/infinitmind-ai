"""Finds new official MCC allotment PDFs, reads them and updates the college closing ranks, with nobody uploading.

Runs on GitHub (the build machine here cannot reach mcc.nic.in). Steps:
 1. Read the MCC "current events UG" page and list its PDF links.
 2. Keep only FINAL allotment results for Round 2, Round 3 and the stray vacancy round (Round 1 is already in the repo).
 3. Skip a PDF whose bytes are already recorded in data/processed/mcc_sources.json.
 4. Download it, check it is a PDF, run the matching parser (mcc_later_rounds.py / mcc_stray.py), merge all rounds
    (merge_mcc_rounds.py) and run the data tests.
Any failure stops the run with a non-zero exit and writes nothing, so the website keeps the last good data.
A numbered round we have no layout for (Round 4+) also stops the run: guessing columns would give wrong ranks.

Usage: python scripts/automation/fetch_mcc.py [--dry-run]
"""
import hashlib
import html
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[2]
STATE = ROOT / "data" / "processed" / "mcc_sources.json"
PAGES = ["https://mcc.nic.in/current-events-ug/"]
PARSERS = {2: "mcc_later_rounds.py", 3: "mcc_later_rounds.py", 4: "mcc_stray.py"}
MAX_BYTES = 60_000_000


def links(page_html: str, base: str) -> list[tuple[str, str]]:
    """(link text, absolute URL) for every link to a PDF."""
    out = []
    for m in re.finditer(r'<a\b[^>]*?href\s*=\s*["\']([^"\']+)["\'][^>]*>(.*?)</a>', page_html, re.I | re.S):
        href, inner = m.group(1).strip(), m.group(2)
        if ".pdf" not in href.lower():
            continue
        text = html.unescape(re.sub(r"<[^>]+>", " ", inner))
        out.append((re.sub(r"\s+", " ", text).strip(), urljoin(base, href.replace(" ", "%20"))))
    return out


def classify(text: str, url: str) -> int | None:
    """Round number (4 = stray vacancy round) for a FINAL allotment result, else None. Round 1 returns None."""
    t = f"{text} {url}".lower().replace("_", " ").replace("-", " ").replace("%20", " ")
    if "provisional" in t or "final" not in t:
        return None
    if not re.search(r"allot|alloc|result", t):
        return None
    if "stray" in t:
        return 4
    m = re.search(r"round\s*(\d+|i{1,3}v?|iv)\b", t)
    if not m:
        return None
    word = m.group(1)
    n = int(word) if word.isdigit() else {"i": 1, "ii": 2, "iii": 3, "iv": 4}.get(word)
    if n == 1:
        return None
    if n is None or n not in PARSERS or n == 4:
        raise SystemExit(f"Found a final result for Round {word} ({url}) but there is no parser layout for it yet. Add one to mcc_later_rounds.py.")
    return n


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "InfiniteMind-data-updater (+https://github.com)"})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise SystemExit(f"{url} is larger than {MAX_BYTES} bytes")
    return data


def run(*cmd: str) -> None:
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    sys.stdout.write(r.stdout[-1500:])
    if r.returncode:
        sys.stderr.write(r.stderr[-1500:])
        raise SystemExit(f"Step failed: {' '.join(cmd)}")


def main() -> None:
    dry = "--dry-run" in sys.argv
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    found: dict[int, tuple[str, str]] = {}
    for page in PAGES:
        for text, url in links(fetch(page).decode("utf-8", "replace"), page):
            n = classify(text, url)
            if n:
                found.setdefault(n, (text, url))
    print("Final results found:", {n: u for n, (_, u) in found.items()} or "none")
    changed = False
    with tempfile.TemporaryDirectory() as tmp:
        for n, (text, url) in sorted(found.items()):
            data = fetch(url)
            if not data.startswith(b"%PDF"):
                raise SystemExit(f"{url} is not a PDF")
            digest = hashlib.sha256(data).hexdigest()
            if state.get(str(n), {}).get("sha256") == digest:
                print(f"Round {n}: unchanged")
                continue
            print(f"Round {n}: new or changed file ({text!r})")
            if dry:
                continue
            pdf = Path(tmp) / f"round{n}.pdf"
            pdf.write_bytes(data)
            if n == 4:
                run(sys.executable, "scripts/extract/mcc_stray.py", str(pdf))
            else:
                run(sys.executable, "scripts/extract/mcc_later_rounds.py", str(n), str(pdf))
            state[str(n)] = {"url": url, "sha256": digest, "title": text}
            changed = True
    if changed:
        run(sys.executable, "scripts/extract/merge_mcc_rounds.py")
        run("npx", "vitest", "run", "src/lib/admissions")
        STATE.write_text(json.dumps(state, indent=1, ensure_ascii=False) + "\n")
        print("Closing ranks updated.")
    else:
        print("Nothing to update.")


if __name__ == "__main__":
    main()
