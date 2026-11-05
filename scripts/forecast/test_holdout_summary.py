"""Tests for holdout_summary.py (pure reading/formatting, no model calls)."""
import sys
import unittest
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import holdout_summary as h  # noqa: E402


class HoldoutSummaryTest(unittest.TestCase):
    def test_pct(self):
        self.assertEqual(h.pct(None), "n/a")
        self.assertEqual(h.pct(0.436), "44%")

    def test_coverage_uses_only_asked_years_and_budget(self):
        sec = pd.DataFrame(
            {"year": [2021, 2021, 2026, 2026], "budget": [0.25, 0.5, 0.25, 0.5], "model": [0.4, 0.7, 0.9, 0.95], "random": [0.25, 0.5, 0.25, 0.5], "hindsight": [1, 1, 1, 1]}
        )
        c = h.coverage(sec, [2021], 0.25)
        self.assertAlmostEqual(c["model"], 0.4)
        self.assertIsNone(h.coverage(sec, [2022], 0.25))

    def test_report_says_high_probability_not_prediction_of_questions(self):
        text = h.render(h.summarise())
        self.assertIn("high-probability topics", text)
        self.assertNotIn("questions that will come*", text)

    def test_model_beats_random_in_every_subject_at_25_percent(self):
        for name, r in h.summarise().items():
            self.assertGreater(r["read25_test"]["model"], r["read25_test"]["random"], name)


if __name__ == "__main__":
    unittest.main()
