import json, sys
sys.path.insert(0, '/home/claude/pyqtools')
from classify import style

o = json.load(open('/home/claude/pyq/normalized.json'))
L = json.load(open('/home/claude/pyqtools/labels.json'))
HALVES = {2011: 150, 2013: 135, 2014: 135, 2018: 135, 2021: 150, 2022: 150}  # last botany question
missing = []
for x in o:
    y, n = x['year'], x['q_no']
    if y in HALVES:
        x['subject'] = 'botany' if n <= HALVES[y] else 'zoology'
    else:
        lab = L[str(y)]
        s = lab['s'].replace(' ', '')
        i = n - lab['start']
        if not (0 <= i < len(s)):
            missing.append(x['id']); continue
        x['subject'] = {'B': 'botany', 'Z': 'zoology'}[s[i]]
    x['style'] = style(x['stem_en'], x['options_en'], x['has_diagram'])
    if x['answer'] is None and not x['needs_review']:
        x['needs_review'] = True; x['review_reason'] = 'No answer found in source'
assert not missing, missing
for y, lab in L.items():
    assert len(lab['s'].replace(' ', '')) in (90, 100), (y, len(lab['s'].replace(' ', '')))
with open('/home/claude/pyq/biology_2007_2022.jsonl', 'w', encoding='utf-8') as f:
    for x in o:
        f.write(json.dumps(x, ensure_ascii=False) + '\n')
import collections
print('total', len(o), collections.Counter(x['subject'] for x in o), collections.Counter(x['style'] for x in o))
print('approved-ready', sum(1 for x in o if x['answer'] and not x['needs_review']), 'drafts', sum(1 for x in o if x['needs_review'] or not x['answer']))
