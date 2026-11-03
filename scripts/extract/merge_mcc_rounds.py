"""Closing ranks over all MCC rounds so far = for each college, course, quota and candidate category, the highest
rank allotted in ANY round. Reads Round 1 (mcc_closing.py), the new allotments of Rounds 2 and 3
(mcc_later_rounds.py) and the stray vacancy round (mcc_stray.py) and writes data/processed/mcc_closing_2026.json (read by src/lib/admissions/mccClosing.ts).

Names differ a little between the PDFs, so a later-round institute is matched to a Round 1 one when the Round 1 name
starts with it, or it starts with the Round 1 name (letters and digits only, ignoring case), and exactly one Round 1 institute does. Quotas are matched the
same way on the longest Round 1 quota. Anything that does not match is kept under its own name, never dropped.
`allotted` counts every allotment made, so a candidate who upgraded is counted in each round.
Usage: python3 scripts/extract/merge_mcc_rounds.py
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

D = Path(__file__).resolve().parents[2] / "data" / "processed"
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
# Same college, spelled differently in two PDFs (checked by hand). Later-round start -> Round 1 start.
ALIASES = {"Srinivasan Medical College and hospital Tiruchirapalli": "Srinivasan Medical College and Hospital,NH-45"}


def main() -> None:
    r1 = json.loads((D / "mcc_round1_2026.json").read_text(encoding="utf-8"))
    later = [json.loads((D / f"mcc_round{n}_new_2026.json").read_text(encoding="utf-8")) for n in (2, 3, 4) if (D / f"mcc_round{n}_new_2026.json").exists()]
    if not later:
        sys.exit("No Round 2/3 files. Run mcc_later_rounds.py first.")
    insts: dict[str, str] = {}
    for r in r1["rows"]:
        insts.setdefault(norm(r["institute"]), r["institute"])
    quotas = sorted({r["quota"] for r in r1["rows"] if r["quota"]}, key=lambda q: -len(norm(q)))
    cache_i: dict[str, str] = {}
    all_later = {r["institute"] for src in later for r in src["rows"]}
    unmatched = {n for n in all_later if not any(i.startswith(norm(n)) or (len(i) >= 15 and norm(n).startswith(i)) for i in insts)}
    stats = Counter()

    def inst_for(name: str) -> str:
        name = name.removeprefix("Self-Financed Merit ") if name.startswith("Self-Financed Merit Datta") else name  # quota text spilled into the name
        for start, canon in ALIASES.items():
            if name.startswith(start):
                for v in insts.values():
                    if v.startswith(canon):
                        return v
        if name not in cache_i:
            k = norm(name)
            # Round 1 names are cut short in the PDF, so either name may be the longer one.
            hits = [v for n, v in insts.items() if n.startswith(k) or (len(n) >= 15 and k.startswith(n))]
            stats["institute matched" if len(hits) == 1 else "institute ambiguous" if hits else "institute new"] += 1
            if len(hits) == 1:
                cache_i[name] = hits[0]
            elif hits:
                cache_i[name] = name
            else:
                # Not in Round 1: the same college is cut at different places across rounds, so use the shortest
                # later-round name that this one starts with.
                shorter = [n for n in unmatched if len(norm(n)) >= 15 and k.startswith(norm(n))]
                cache_i[name] = min(shorter, key=lambda n: len(norm(n))) if shorter else name
        return cache_i[name]

    def quota_for(q: str) -> str:
        k = norm(q)
        for c in quotas:
            if k.startswith(norm(c)):
                return c
        stats["quota unmatched"] += 1
        return re.sub(r"\s*,\s*$", "", q).strip()

    agg: dict[tuple, list[int]] = {}
    for r in r1["rows"]:
        agg[(r["institute"], r["course"], r["quota"], r["category"])] = [r["closingRank"], r["allotted"]]
    n_new = 0
    for src in later:
        for r in src["rows"]:
            key = (inst_for(r["institute"]), r["course"], quota_for(r["quota"]), r["category"])
            a = agg.setdefault(key, [0, 0])
            a[0] = max(a[0], r["rank"])
            a[1] += 1
            n_new += 1
    rows = [{"institute": k[0], "course": k[1], "quota": k[2], "category": k[3], "closingRank": v[0], "allotted": v[1]} for k, v in sorted(agg.items())]
    # Closing rank can only grow when rounds are added.
    before = {(r["institute"], r["course"], r["quota"], r["category"]): r["closingRank"] for r in r1["rows"]}
    for r in rows:
        k = (r["institute"], r["course"], r["quota"], r["category"])
        assert r["closingRank"] >= before.get(k, 0)
    rounds = max(s["round"] for s in later)
    # Round 4 is the stray vacancy round, not a numbered counselling round.
    label = "1 to 3 and the stray vacancy round" if rounds == 4 else f"1 to {rounds}"
    out = {
        "source": f"MCC NEET UG 2026 counselling, rounds {label}, final seat allotment results (mcc.nic.in)",
        "round": rounds,
        "label": label,
        "candidates": r1["candidates"],
        "newAllotments": n_new,
        "rows": rows,
    }
    (D / "mcc_closing_2026.json").write_text(json.dumps(out, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    grew = sum(1 for r in rows if (r["institute"], r["course"], r["quota"], r["category"]) in before and r["closingRank"] > before[(r["institute"], r["course"], r["quota"], r["category"])])
    print(f"{len(rows)} rows ({len(r1['rows'])} in round 1), {n_new} new allotments, {grew} closing ranks grew, {len({r['institute'] for r in rows})} institutes; {dict(stats)}")


if __name__ == "__main__":
    main()
