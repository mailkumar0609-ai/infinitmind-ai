import json, re, collections, sys
recs = json.load(open('/home/claude/pyq/parsed.json'))
FIG = re.compile(r'\b(figure|fig\.|diagram|given below showing|shown (below|above|in the)|graph|labelled|marked as|structure (given|shown)|following structure|the following figure|picture)\b', re.I)
BAD = re.compile(r'([\uf000-\uf8ff]|\(cid:|Sol\.|Answer\s*\(|Ans\s*\.?\s*\[|Students may find|Correct choice|Solution\s*:)')
flags = collections.defaultdict(list)
for r in recs:
    k = f"{r['year']}-Q{r['q_no']}"
    st, op = r['stem_en'], r['options_en']
    if len(st) < 12: flags['short_stem'].append(k)
    for l, v in op.items():
        if not v.strip(): flags['empty_option'].append(f"{k}{l}")
        if len(v) > 260: flags['long_option'].append(f"{k}{l}")
    if BAD.search(st + ' '.join(op.values())): flags['leftover'].append(k)
    if FIG.search(st): flags['figure'].append(k)
    if r['answer'] is None: flags['no_answer'].append(k)
    if r['answer'] == 'BONUS': flags['bonus'].append(k)
    if re.search(r'[A-Z]\s*$', st) and len(st) < 40: pass
for f, v in flags.items():
    print(f, len(v), v[:40])
print('total', len(recs))
