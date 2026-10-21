"""Tests for book_to_tags.py. Run: python3 scripts/data/test_book_to_tags.py"""
import collections, json, os, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
import book_to_tags as bk
from ncert_bio_concepts import CHAPTERS


def test_chapter_map_covers_all_38_book_chapters():
    ids = {c[0] for c in CHAPTERS}
    assert sorted(bk.BOOK_CHAPTER) == list(range(1, 39))
    assert set(bk.BOOK_CHAPTER.values()) == ids  # every chapter (current + removed) exactly once
    assert bk.BOOK_CHAPTER[11] == 'bio11-x11' and bk.BOOK_CHAPTER[13] == 'bio11-ch11' and bk.BOOK_CHAPTER[38] == 'bio12-x16'


def test_topic_prior_and_keywords():
    b = {'chapter_no': 2, 'q_no': 1, 'topic': '2.3 Kingdom Fungi', 'stem': 'Which one is a fungus?', 'options': {'A': 'x', 'B': 'y', 'C': 'z', 'D': 'w'}}
    counts = collections.defaultdict(collections.Counter)
    counts['2|2.3 Kingdom Fungi']['bio11-ch02-fungi'] = 5
    assert bk.assign(b, counts) == 'bio11-ch02-fungi'


def test_skips_papers_we_hold_and_expands_years():
    book = [
        {'chapter_no': 2, 'q_no': 1, 'topic': '2.3 Kingdom Fungi', 'stem': 'Mycelium of fungi', 'options': {'A': 'a', 'B': 'b', 'C': 'c', 'D': 'd'},
         'labels': [[1992, 'main'], [1991, 'main'], [2010, 'main'], [2010, 'mains']]},
        {'chapter_no': 2, 'q_no': 2, 'topic': '2.3 Kingdom Fungi', 'stem': 'Unlabelled', 'options': {'A': 'a', 'B': 'b', 'C': 'c', 'D': 'd'}, 'labels': []},
    ]
    d = tempfile.mkdtemp()
    p = lambda n: os.path.join(d, n)
    open(p('book.jsonl'), 'w').write(''.join(json.dumps(r) + '\n' for r in book))
    json.dump([[2, 1, 'X_q1']], open(p('m.json'), 'w'))
    open(p('tags.jsonl'), 'w').write(json.dumps({'id': 'X_q1', 'concepts': [['bio11-ch02-fungi', 1.0]]}) + '\n')
    bk.main(p('book.jsonl'), p('m.json'), p('tags.jsonl'), p('out.jsonl'))
    rows = [json.loads(l) for l in open(p('out.jsonl'))]
    assert sorted((r['year'], r['paper_kind']) for r in rows) == [(1991, 'main'), (1992, 'main'), (2010, 'mains')]
    assert all(r['concepts'] == [['bio11-ch02-fungi', 1.0]] for r in rows)


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ok')
