"""Build compact Supabase import batches from a question JSONL file."""
import json, sys, os, hashlib, collections

src, outdir, N = sys.argv[1], sys.argv[2], int(sys.argv[3])
os.makedirs(outdir, exist_ok=True)
for f in os.listdir(outdir):
    os.remove(os.path.join(outdir, f))
o = [json.loads(l) for l in open(src, encoding='utf-8')]

def pid(x):
    return x['id'].rsplit('_q', 1)[0]

papers = {}
for x in o:
    papers.setdefault(pid(x), x)
lit = lambda v: 'null' if v is None else "'" + str(v).replace("'", "''") + "'"
rows = []
for k, x in sorted(papers.items()):
    rows.append(f"({lit(k)}, {x['year']}, {lit(x['exam'])}, {lit(x['paper'])}, {lit(x['set_code'])}, '{{en}}', {lit(x['source_file'])}, {lit(x['answer_source'])})")
open(f'{outdir}/00_papers.sql', 'w').write(
    "insert into papers (id, year, exam, paper, set_code, languages, source_file, notes) values\n" + ",\n".join(rows) +
    "\non conflict (id) do update set source_file = excluded.source_file, notes = excluded.notes;")

TPL = """with d as (select x.*, regexp_replace(x.id, '_q[0-9]+$', '') as pid from jsonb_to_recordset($j${data}$j$::jsonb) as x(id text, qn int, sub text, st text, sty text, ans text, nr boolean, rr text, hd int, o jsonb)),
q as (insert into questions (id, source, paper_id, q_no, section, subject_id, stem_en, style, answer, answer_source, has_diagram, status, needs_review, review_reason, extraction_confidence)
  select d.id, 'pyq', d.pid, d.qn, 'Biology', case d.sub when 'b' then 'botany' else 'zoology' end, d.st, d.sty, d.ans, p.notes,
    coalesce(d.hd, 0) = 1, case when d.ans is not null and not d.nr then 'approved' else 'draft' end, d.nr, d.rr, 0.9
  from d join papers p on p.id = d.pid
  on conflict (id) do update set stem_en = excluded.stem_en, subject_id = excluded.subject_id, style = excluded.style, answer = excluded.answer,
    answer_source = excluded.answer_source, has_diagram = excluded.has_diagram, needs_review = excluded.needs_review,
    review_reason = excluded.review_reason, extraction_confidence = excluded.extraction_confidence,
    status = case when questions.reviewed_by is not null then questions.status else excluded.status end
  returning id)
insert into question_options (question_id, label, text_en)
select d.id, chr(65 + i), d.o ->> i from d cross join generate_series(0, 3) as i
on conflict (question_id, label) do update set text_en = excluded.text_en;"""
cur, size, n = [], 0, 1
def flush():
    global cur, size, n
    if not cur: return
    s = json.dumps(cur, ensure_ascii=False, separators=(',', ':'))
    assert '$j$' not in s
    open(f'{outdir}/{n:02d}.sql', 'w', encoding='utf-8').write(TPL.format(data=s))
    cur, size, n = [], 0, n + 1
for x in o:
    r = {"id": x['id'], "qn": x['q_no'], "sub": x['subject'][0], "st": x['stem_en'], "sty": x['style'], "ans": x['answer'],
         "nr": x['needs_review'], "o": [x['options_en'][k] for k in 'ABCD']}
    if x['review_reason']: r['rr'] = x['review_reason']
    if x['has_diagram']: r['hd'] = 1
    b = len(json.dumps(r, ensure_ascii=False))
    if size + b > N:
        flush()
    cur.append(r); size += b
flush()
# expected checksum per paper, same formula as the SQL check
g = collections.defaultdict(list)
for x in o:
    opts = '|'.join(f"{k}:{x['options_en'][k]}" for k in 'ABCD')
    g[pid(x)].append((x['q_no'], f"{x['id']}|{x['subject']}|{x['style']}|{x['answer'] or '-'}|{x['stem_en']}|{opts}"))
exp = {k: [len(v), hashlib.md5('#'.join(s for _, s in sorted(v)).encode()).hexdigest()] for k, v in g.items()}
json.dump(exp, open(f'{outdir}/expected.json', 'w'), indent=1)
print('batches', n - 1, 'papers', len(papers))
