import unittest
from candlepattern.pattern_validator import within_action_window

class ActionWindowTests(unittest.TestCase):
    def test_pattern_is_actionable_for_zero_to_two_later_closed_candles(self):
        for age in (0, 1, 2):
            self.assertTrue(within_action_window({"end_index": 100-age}, 100))

    def test_pattern_expires_after_three_later_closed_candles(self):
        for age in (3, 4, 5, 20):
            self.assertFalse(within_action_window({"end_index": 100-age}, 100))

    def test_invalid_end_index_is_not_actionable(self):
        self.assertFalse(within_action_window({"end_index": "bad"}, 100))

if __name__ == "__main__":
    unittest.main()
