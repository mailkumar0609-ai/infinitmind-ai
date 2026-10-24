"""S6 backtest: how well do simple frequency models forecast which Biology chapters/concepts NEET will ask?

Rolling backtest: for each test year Y (2021-2025) a model sees ONLY papers from years < Y.
Models
  uniform      every current-syllabus chapter/concept equally likely (the "no model" baseline)
  last_year    the previous paper's distribution
  freq_07_20   mean share over 2007-2020 only, frozen (the plan as first stated)
  freq_all     mean share over every year before Y
  recency      exponentially weighted share; half-life picked on 2016-2020 only (no peeking at test years)
Units: share of a paper's Biology questions (papers have 90 or 100), main concept (weight 1.0) only.
Removed-syllabus chapters are never predicted; how much of each test paper came from them is reported.
Metrics per test year
  recall@K        share of the year's questions whose chapter/concept is in the model's top K
  oracle@K        best possible recall@K for that year (perfect hindsight) -> ceiling
  brier           P(topic gets >= 1 question) = 1 - exp(-expected count) (Poisson) vs what happened
  mae             mean |expected - actual| questions per chapter
  calibration     concept-level appearance probability, binned, vs observed rate

usage: python3 scripts/data/backtest_frequency.py data/processed/biology_2007_2025.jsonl \
           data/processed/biology_tags.jsonl data/processed/backtest
"""
import csv, json, math, os, sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(__file__))
from ncert_bio_concepts import CHAPTERS, concept_in_syllabus
import ncert_pc_concepts as pc  # noqa: E402

# chapter-id prefix of each subject group's NCERT chapters (Biology = Botany + Zoology, one 90-question half)
PREFIX = {'biology': 'bio', 'physics': 'phy', 'chemistry': 'che'}

TEST_YEARS = list(range(2021, 2026))
CH_K = (5, 10, 15)
CO_K = (20, 40)


def syllabus(subject='biology'):
    """Current-syllabus chapters and concepts of one subject group ('biology', 'physics' or 'chemistry')."""
    chapters, in_syl = (CHAPTERS, concept_in_syllabus) if subject == 'biology' else \
        ([c for c in pc.CHAPTERS if c[0].startswith(PREFIX[subject])], pc.concept_in_syllabus)
    cur_ch, cur_co, co_ch, names = [], [], {}, {}
    for ch_id, _s, _c, _n, name, cur, cons in chapters:
        names[ch_id] = name
        if cur:
            cur_ch.append(ch_id)
        for slug, cname, *_rest in cons:
            cid = f'{ch_id}-{slug}'
            co_ch[cid] = ch_id
            names[cid] = cname
            if in_syl(cid, cur):
                cur_co.append(cid)
    return cur_ch, cur_co, co_ch, names


def load(q_path, t_path, subject=None):
    """-> {year: {'n': questions, 'ch': Counter, 'co': Counter}} using each question's main concept.
    Both arguments may be comma-separated lists. A tag record may carry its own 'year';
    records marked 'duplicate_of' (same question printed twice) are not counted. With subject, only tags of that
    subject group's chapters count (the Physics + Chemistry tag file holds both)."""
    year_of = {}
    for path in q_path.split(','):
        for line in open(path):
            r = json.loads(line)
            year_of[r['id']] = r['year']
    data = defaultdict(lambda: {'n': 0, 'ch': Counter(), 'co': Counter()})
    for path in t_path.split(','):
        for line in open(path):
            t = json.loads(line)
            if t.get('duplicate_of') or (subject and not t['chapter_id'].startswith(PREFIX[subject])):
                continue
            d = data[t.get('year') or year_of[t['id']]]
            d['n'] += 1
            d['ch'][t['chapter_id']] += 1
            d['co'][t['concepts'][0][0]] += 1
    return dict(data)


def shares(d, level):
    return {k: v / d['n'] for k, v in d[level].items()}


def restrict(pred, universe):
    """Keep only current-syllabus topics, renormalise to sum 1 (uniform if nothing left)."""
    p = {k: pred.get(k, 0.0) for k in universe}
    s = sum(p.values())
    return {k: v / s for k, v in p.items()} if s > 0 else {k: 1 / len(universe) for k in universe}


def predict(model, data, year, level, universe, half_life=4.0):
    train = sorted(y for y in data if y < year)
    if model == 'uniform':
        return {k: 1 / len(universe) for k in universe}
    if model == 'last_year':
        return restrict(shares(data[train[-1]], level), universe)
    if model == 'freq_07_20':
        train = [y for y in train if 2007 <= y <= 2020]
    w = {y: (0.5 ** ((year - 1 - y) / half_life) if model == 'recency' else 1.0) for y in train}
    acc = Counter()
    for y in train:
        for k, v in shares(data[y], level).items():
            acc[k] += w[y] * v
    tot = sum(w.values())
    return restrict({k: v / tot for k, v in acc.items()}, universe)


def top_k(pred, k):
    return [t for t, _ in sorted(pred.items(), key=lambda kv: (-kv[1], kv[0]))[:k]]


def recall_at_k(pred, actual_counts, n, k):
    vals = set(pred.values())
    if len(vals) == 1:  # all tied (uniform): use the expectation, not an arbitrary alphabetical tie-break
        return k / len(pred) * sum(actual_counts.get(t, 0) for t in pred) / n
    return sum(actual_counts.get(t, 0) for t in top_k(pred, k)) / n


def oracle_at_k(actual_counts, universe, n, k):
    return sum(sorted((actual_counts.get(t, 0) for t in universe), reverse=True)[:k]) / n


def p_appear(share, n):
    return 1 - math.exp(-share * n)


def brier(pred, actual_counts, n):
    return sum((p_appear(p, n) - (1 if actual_counts.get(t, 0) > 0 else 0)) ** 2 for t, p in pred.items()) / len(pred)


def mae(pred, actual_counts, n):
    return sum(abs(p * n - actual_counts.get(t, 0)) for t, p in pred.items()) / len(pred)


def pick_half_life(data, cur_co, candidates=(1, 2, 3, 4, 6, 8, 12)):
    """Choose half-life by concept Brier on validation years 2016-2020 (all strictly before the test window)."""
    best = None
    for h in candidates:
        score = sum(brier(predict('recency', data, y, 'co', cur_co, h), data[y]['co'], data[y]['n'])
                    for y in range(2016, 2021)) / 5
        if best is None or score < best[1]:
            best = (h, score)
    return best[0]


def run(q_path, t_path, outdir):
    os.makedirs(outdir, exist_ok=True)
    cur_ch, cur_co, co_ch, names = syllabus()
    data = load(q_path, t_path)
    hl = pick_half_life(data, cur_co)
    models = ['uniform', 'last_year', 'freq_07_20', 'freq_all', 'recency']
    rows, calib = [], defaultdict(lambda: [0, 0, 0.0])  # bin -> [n, hits, sum p]
    for y in TEST_YEARS:
        d = data[y]
        n = d['n']
        removed = sum(v for k, v in d['ch'].items() if k not in cur_ch)
        rows.append(dict(model='(paper)', year=y, metric='removed_syllabus_share', value=removed / n))
        for k in CH_K:
            rows.append(dict(model='oracle', year=y, metric=f'ch_recall@{k}', value=oracle_at_k(d['ch'], cur_ch, n, k)))
        for k in CO_K:
            rows.append(dict(model='oracle', year=y, metric=f'co_recall@{k}', value=oracle_at_k(d['co'], cur_co, n, k)))
        for m in models:
            pch = predict(m, data, y, 'ch', cur_ch, hl)
            pco = predict(m, data, y, 'co', cur_co, hl)
            for k in CH_K:
                rows.append(dict(model=m, year=y, metric=f'ch_recall@{k}', value=recall_at_k(pch, d['ch'], n, k)))
            for k in CO_K:
                rows.append(dict(model=m, year=y, metric=f'co_recall@{k}', value=recall_at_k(pco, d['co'], n, k)))
            rows.append(dict(model=m, year=y, metric='ch_brier', value=brier(pch, d['ch'], n)))
            rows.append(dict(model=m, year=y, metric='co_brier', value=brier(pco, d['co'], n)))
            rows.append(dict(model=m, year=y, metric='ch_mae', value=mae(pch, d['ch'], n)))
            if m == 'recency':
                for t, p in pco.items():
                    pa = p_appear(p, n)
                    b = min(int(pa * 5), 4)  # 0-20%, 20-40%, ... 80-100%
                    calib[b][0] += 1
                    calib[b][1] += 1 if d['co'].get(t, 0) > 0 else 0
                    calib[b][2] += pa
    with open(f'{outdir}/backtest_by_year.csv', 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['model', 'year', 'metric', 'value'])
        w.writeheader()
        for r in rows:
            w.writerow({**r, 'value': round(r['value'], 4)})
    # mean over test years
    agg = defaultdict(list)
    for r in rows:
        agg[(r['model'], r['metric'])].append(r['value'])
    summary = {f'{m}|{k}': sum(v) / len(v) for (m, k), v in agg.items()}
    with open(f'{outdir}/backtest_summary.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['model', 'metric', 'mean_2021_2025'])
        for key in sorted(summary):
            m, k = key.split('|')
            w.writerow([m, k, round(summary[key], 4)])
    with open(f'{outdir}/backtest_calibration.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['predicted_band', 'concepts', 'mean_predicted', 'observed_rate'])
        for b in range(5):
            n_, h_, s_ = calib[b]
            w.writerow([f'{b*20}-{b*20+20}%', n_, round(s_ / n_, 3) if n_ else '', round(h_ / n_, 3) if n_ else ''])
    # what the model would show for the next exam (all data, recency) -> for the founder to eyeball
    nxt = max(data) + 1
    pch = predict('recency', data, nxt, 'ch', cur_ch, hl)
    pco = predict('recency', data, nxt, 'co', cur_co, hl)
    with open(f'{outdir}/forecast_{nxt}_recency_chapters.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['rank', 'chapter_id', 'chapter', 'expected_questions_of_90', 'p_at_least_one'])
        for i, t in enumerate(top_k(pch, len(pch)), 1):
            w.writerow([i, t, names[t], round(pch[t] * 90, 2), round(p_appear(pch[t], 90), 3)])
    with open(f'{outdir}/forecast_{nxt}_recency_concepts.csv', 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['rank', 'concept_id', 'concept', 'chapter', 'expected_questions_of_90', 'p_at_least_one'])
        for i, t in enumerate(top_k(pco, len(pco)), 1):
            w.writerow([i, t, names[t], names[co_ch[t]], round(pco[t] * 90, 2), round(p_appear(pco[t], 90), 3)])
    return hl, summary


if __name__ == '__main__':
    hl, s = run(*sys.argv[1:4])
    print('half_life', hl)
    for m in ['uniform', 'last_year', 'freq_07_20', 'freq_all', 'recency', 'oracle']:
        print(f'{m:11s}', '  '.join(f"{k}={s[f'{m}|{k}']:.3f}" for k in
              ['ch_recall@5', 'ch_recall@10', 'ch_recall@15', 'co_recall@20', 'co_recall@40', 'ch_brier', 'co_brier', 'ch_mae']
              if f'{m}|{k}' in s))
    print('removed_syllabus_share', round(s['(paper)|removed_syllabus_share'], 3))
