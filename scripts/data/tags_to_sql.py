"""Write idempotent SQL that loads the NCERT Biology concept map and the PYQ concept tags.

usage: python3 scripts/data/tags_to_sql.py data/processed/biology_tags.jsonl data/processed/sql
Outputs: 01_chapters_concepts.sql, 02_tags_<n>.sql (compact: question/concept ids are sent as indexes).
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from ncert_bio_concepts import CHAPTERS, concept_in_syllabus


def lit(s):
    return "'" + str(s).replace("'", "''") + "'"


def main(tags_path, outdir, max_rows=700):
    os.makedirs(outdir, exist_ok=True)
    ch_rows, co_rows, concept_ids = [], [], []
    for ch_id, subj, cls, no, name, cur, cons in CHAPTERS:
        ch_rows.append(f"({lit(ch_id)}, {lit(subj)}, {cls}, {no}, {lit(name)}, {'true' if cur else 'false'})")
        for slug, cname, _kw in cons:
            cid = f'{ch_id}-{slug}'
            concept_ids.append(cid)
            co_rows.append(f"({lit(cid)}, {lit(ch_id)}, {lit(cname)}, {'true' if concept_in_syllabus(cid, cur) else 'false'})")
    with open(f'{outdir}/01_chapters_concepts.sql', 'w') as f:
        f.write('insert into chapters (id, subject_id, ncert_class, ncert_chapter_no, name_en, in_current_syllabus) values\n'
                + ',\n'.join(ch_rows)
                + '\non conflict (id) do update set subject_id = excluded.subject_id, ncert_class = excluded.ncert_class,'
                  ' ncert_chapter_no = excluded.ncert_chapter_no, name_en = excluded.name_en, in_current_syllabus = excluded.in_current_syllabus;\n')
        f.write('insert into concepts (id, chapter_id, name_en, in_current_syllabus) values\n' + ',\n'.join(co_rows)
                + '\non conflict (id) do update set chapter_id = excluded.chapter_id, name_en = excluded.name_en,'
                  ' in_current_syllabus = excluded.in_current_syllabus;\n')
    cidx = {c: i for i, c in enumerate(concept_ids)}
    tags = [json.loads(l) for l in open(tags_path)]
    papers = sorted({t['id'].rsplit('_q', 1)[0] for t in tags})
    pidx = {p: i for i, p in enumerate(papers)}
    rows = []
    for t in tags:
        p, q = t['id'].rsplit('_q', 1)
        rows.append([pidx[p], int(q)] + [cidx[c] for c, _w in t['concepts']])
    head = ('with p as (select * from unnest(array[' + ','.join(lit(p) for p in papers) + ']) with ordinality as p(pid, i)),\n'
            'c as (select * from unnest(array[' + ','.join(lit(c) for c in concept_ids) + ']) with ordinality as c(cid, i)),\n')
    n = 0
    for start in range(0, len(rows), max_rows):
        chunk = rows[start:start + max_rows]
        n += 1
        body = (head +
                f"r as (select (x->>0)::int + 1 as pi, (x->>1)::int as qn, x as arr from jsonb_array_elements($j${json.dumps(chunk, separators=(',', ':'))}$j$::jsonb) as x),\n"
                "t as (select p.pid || '_q' || r.qn as qid, k.ord, c.cid from r join p on p.i = r.pi\n"
                "      cross join lateral jsonb_array_elements_text(r.arr) with ordinality as k(v, ord)\n"
                "      join c on c.i = k.v::int + 1 where k.ord > 2),\n"
                "u as (update questions q set chapter_id = co.chapter_id from t join concepts co on co.id = t.cid\n"
                "      where q.id = t.qid and t.ord = 3 returning q.id)\n"
                "insert into question_concepts (question_id, concept_id, weight, tagged_by, verified)\n"
                "select t.qid, t.cid, case when t.ord = 3 then 1.0 else 0.5 end, 'llm', false from t join questions qq on qq.id = t.qid\n"
                "on conflict (question_id, concept_id) do update set weight = excluded.weight;\n")
        open(f'{outdir}/02_tags_{n}.sql', 'w').write(body)
    print('chapters', len(ch_rows), 'concepts', len(co_rows), 'questions', len(rows), 'batches', n)


if __name__ == '__main__':
    main(*sys.argv[1:3])
