"""Turn the chapterwise PYQ book extraction into per-paper concept tags for the forecaster.

The book (MTG Chapterwise Topicwise Biology, 1988-2020) groups every question by NCERT chapter and topic
and prints the years it was asked, e.g. "(1992, 1991)", "(Mains 2011)", "(NEET-II 2016)".
Only questions, year labels and topic headings are used — never the book's hints or explanations.

Concept = argmax over the chapter's concepts of  log P(concept | book topic) + LAMBDA * keyword score,
with P(concept | topic) learned from questions that are also in our hand-tagged 2007-2020 papers.
Leave-one-year-out check on those papers: 82% of main concepts agree with the hand tags (89% when the chapter agrees).

Papers we already hold as hand-tagged originals (2007-2020 main papers) are skipped, so nothing is double-counted.
A question printed with several years counts once for each year.

usage: python3 scripts/data/book_to_tags.py book.jsonl matches.json out.jsonl
  book.jsonl   one record per book question: chapter_no, q_no, topic, stem, options, labels [[year, kind]]
  matches.json [[chapter_no, q_no, our_question_id], ...] book questions matched to our hand-tagged papers
"""
import collections, json, math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import tag_concepts as tc

LAMBDA, ALPHA = 0.6, 0.5
# Book chapter numbers follow the pre-2023 NCERT order (Class 11: 22 chapters, Class 12: 16).
C11 = ['ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'ch08', 'ch09', 'ch10', 'x11', 'x12', 'ch11',
       'ch12', 'ch13', 'x16', 'ch14', 'ch15', 'ch16', 'ch17', 'ch18', 'ch19']
C12 = ['x01', 'ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'x09', 'ch08', 'ch09', 'ch10', 'ch11',
       'ch12', 'ch13', 'x16']
BOOK_CHAPTER = {**{i + 1: f'bio11-{c}' for i, c in enumerate(C11)}, **{23 + i: f'bio12-{c}' for i, c in enumerate(C12)}}
HAVE_ORIGINAL = {(y, 'main') for y in range(2007, 2021)}
KINDS = {'main', 'mains', 'karnataka', 'neet2', 'cancelled', 'odisha'}

CH_CONS = collections.defaultdict(list)
for cid, ch, _s, _rx in tc.CONCEPTS:
    CH_CONS[ch].append(cid)


def topic_key(b):
    return f"{b['chapter_no']}|{b['topic']}"


def kw_scores(b):
    return {cid: s for s, cid, _ch in tc.score(b['stem'] + ' ' + ' '.join(b['options'].values()), None)}


def assign(b, topic_counts):
    ch = BOOK_CHAPTER[b['chapter_no']]
    cands = CH_CONS[ch]
    cnt = topic_counts.get(topic_key(b), collections.Counter())
    tot = sum(cnt[c] for c in cands)
    kw = kw_scores(b)
    return max(cands, key=lambda c: (math.log((cnt[c] + ALPHA) / (tot + ALPHA * len(cands))) + LAMBDA * kw.get(c, 0), c))


def main(book_path, matches_path, tags_path, out_path):
    book = [json.loads(l) for l in open(book_path)]
    gold = {json.loads(l)['id']: json.loads(l)['concepts'][0][0] for l in open(tags_path)}
    by_key = {(b['chapter_no'], b['q_no']): b for b in book}
    topic_counts = collections.defaultdict(collections.Counter)
    for ch_no, q_no, qid in json.load(open(matches_path)):
        topic_counts[topic_key(by_key[(ch_no, q_no)])][gold[qid]] += 1
    n = 0
    with open(out_path, 'w') as f:
        for b in book:
            labels = {(y, k) for y, k in b['labels'] if k in KINDS} - HAVE_ORIGINAL
            if not labels:
                continue
            cid = assign(b, topic_counts)
            for y, k in sorted(labels):
                f.write(json.dumps({'id': f"book-c{b['chapter_no']:02d}-q{b['q_no']:03d}-{y}-{k}", 'year': y, 'paper_kind': k,
                                    'chapter_id': BOOK_CHAPTER[b['chapter_no']], 'concepts': [[cid, 1.0]],
                                    'source': 'book-auto'}) + '\n')
                n += 1
    print('tag rows', n)


if __name__ == '__main__':
    main(*sys.argv[1:5])
