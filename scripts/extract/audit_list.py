import json, sys
ys = [int(a) for a in sys.argv[1:]]
for l in open('/home/claude/pyq/biology_2007_2022.jsonl'):
    x = json.loads(l)
    if x['year'] in ys:
        a = x['answer']
        at = x['options_en'].get(a, a) if a else '—'
        print(f"{x['year']%100}-{x['q_no']}: {' '.join(x['stem_en'].split())[:95]} => {a}: {' '.join(str(at).split())[:60]}")
