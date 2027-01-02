"""python3 scripts/data/test_apply_official_keys.py"""
from apply_official_keys import apply

rows = [{"id": "a", "answer": "B", "answer_source": "book"}, {"id": "b", "answer": "C", "answer_source": "book"}, {"id": "c", "answer": "D", "answer_source": "book"}]
keys = {"a": {"a": "A,C", "s": "official", "src": "NTA"}, "b": {"a": "D", "s": "disputed", "src": "x"}}
assert apply(rows, keys) == 1
assert rows[0] == {"id": "a", "answer": "A,C", "answer_source": "NTA"}
assert rows[1]["answer"] == "C" and rows[2]["answer"] == "D"  # a disputed key never changes an answer
assert apply(rows, keys) == 0
print("ok")
