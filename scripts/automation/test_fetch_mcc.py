import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import unittest
from fetch_mcc import classify, links


class Classify(unittest.TestCase):
    def test_final_results_are_recognised(self):
        self.assertEqual(classify("Final Result of UG Round 2 Counselling 2026", "https://mcc.nic.in/a/round_2_final_seat_allocation.pdf"), 2)
        self.assertEqual(classify("Final Allotment Result for Round 3 of UG Counselling 2026", "https://x/y.pdf"), 3)
        self.assertEqual(classify("Final Result of UG Stray Vacancy Round Counselling 2026", "https://x/stray.pdf"), 4)
        self.assertEqual(classify("Final Result UG Round-III Allotment", "https://x/z.pdf"), 3)

    def test_other_pdfs_are_ignored(self):
        self.assertIsNone(classify("Provisional Result of UG Round 2 Counselling 2026", "https://x/a.pdf"))
        self.assertIsNone(classify("Final Allotment Result for Round 1 of UG Counselling 2026", "https://x/a.pdf"))
        self.assertIsNone(classify("Schedule of UG Counselling 2026", "https://x/schedule.pdf"))
        self.assertIsNone(classify("Final list of colleges", "https://x/colleges.pdf"))

    def test_a_round_without_a_parser_stops_the_run(self):
        with self.assertRaises(SystemExit):
            classify("Final Result of UG Round 5 Counselling 2026", "https://x/a.pdf")


class Links(unittest.TestCase):
    def test_pdf_links_with_text_and_relative_urls(self):
        page = '<a href="/wp/Final Result R2.pdf"><span>Final Result of UG Round 2</span> Counselling</a><a href="/about">About</a><A HREF=\'b.PDF\'>B &amp; C</A>'
        self.assertEqual(
            links(page, "https://mcc.nic.in/current-events-ug/"),
            [("Final Result of UG Round 2 Counselling", "https://mcc.nic.in/wp/Final%20Result%20R2.pdf"), ("B & C", "https://mcc.nic.in/current-events-ug/b.PDF")],
        )


if __name__ == "__main__":
    import sys, os
    unittest.main()
