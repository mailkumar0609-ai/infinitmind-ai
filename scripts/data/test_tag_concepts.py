"""Checks for the NCERT Biology concept map and the PYQ tags. Run: python3 scripts/data/test_tag_concepts.py"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from ncert_bio_concepts import CHAPTERS


def test_concept_map():
    ch_ids, keys, cids = set(), set(), set()
    for ch_id, subj, cls, no, name, cur, cons in CHAPTERS:
        assert re.fullmatch(r'bio1[12]-(ch\d\d|x\d\d)', ch_id), ch_id
        assert subj in ('botany', 'zoology') and cls in (11, 12)
        assert ch_id not in ch_ids and (subj, cls, no) not in keys
        ch_ids.add(ch_id); keys.add((subj, cls, no))
        assert cons, f'{ch_id} has no concepts'
        for slug, cname, kw in cons:
            cid = f'{ch_id}-{slug}'
            assert cid not in cids, cid
            cids.add(cid)
            re.compile(kw)
    current = [c for c in CHAPTERS if c[5]]
    assert len(current) == 32, len(current)          # 19 (Class 11) + 13 (Class 12) in the rationalised NCERT
    return cids


def test_tags(cids):
    path = os.path.join(ROOT, 'data/processed/biology_tags.jsonl')
    qs = os.path.join(ROOT, 'data/processed/biology_2007_2025.jsonl')
    if not os.path.exists(path):
        return
    ids = {json.loads(l)['id'] for l in open(qs)}
    tags = [json.loads(l) for l in open(path)]
    assert {t['id'] for t in tags} == ids, 'every question must be tagged exactly once'
    for t in tags:
        assert t['concepts'] and t['concepts'][0][1] == 1.0
        assert all(c in cids for c, _ in t['concepts']), t
        assert t['concepts'][0][0].startswith(t['chapter_id'] + '-'), t


if __name__ == '__main__':
    test_tags(test_concept_map())
    print('ok')
