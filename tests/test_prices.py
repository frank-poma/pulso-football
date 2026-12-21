from unittest import TestCase
from src.odds import decimal_price, quotes


class TestPrices(TestCase):
    def test_conversion(self):
        self.assertEqual(decimal_price("+250"), 3.50)
        self.assertEqual(decimal_price("-200"), 1.50)
        self.assertEqual(decimal_price(-105), 1.95)
        for value in [0, "-", "", None, "NaN", 50]:
            self.assertIsNone(decimal_price(value))

    def test_markets(self):
        offer = dict(
            provider={"name": "DraftKings"},
            moneyline={
                "home": {"close": {"odds": "+105"}},
                "away": {"open": {"odds": "-100"}},
                "draw": {"close": {"odds": "+280"}},
            },
            total={
                "over": {"close": {"odds": "-110", "line": "o2.5"}},
                "under": {"close": {"odds": "-120", "line": "u3.5"}},
            },
        )
        self.assertEqual(
            quotes([offer], "today"),
            dict(
                source="DraftKings",
                prices={"0": 2.05, "1": 3.8, "4": 1.91, "total:under:3.5": 1.83},
                checked="today",
            ),
        )
        self.assertIsNone(quotes([], "today"))
        self.assertEqual(
            quotes(
                [
                    {
                        "provider": {"name": "DraftKings"},
                        "overUnder": 3.5,
                        "pointSpread": {
                            "home": {"close": {"odds": "-125", "line": "−1.50"}}
                        },
                        "total": {"over": {"close": {"odds": "+100"}}},
                    }
                ],
                "today",
            )["prices"],
            {"total:over:3.5": 2, "hcp:home:-1.5": 1.8},
        )

    def test_live_prices_never_use_closing_lines(self):
        offer = {
            "provider": {"name": "DraftKings"},
            "moneyline": {"home": {"close": {"odds": "+175"}, "live": {"odds": "OFF"}}},
            "overUnder": 2.5,
            "total": {
                "over": {"live": {"odds": "+125", "line": "o6.5"}},
                "under": {"live": {"odds": "-120"}},
            },
            "pointSpread": {"home": {"live": {"line": "+3.5", "odds": "+475"}}},
        }
        self.assertEqual(
            quotes([offer], "now", live=True)["prices"],
            {"total:over:6.5": 2.25, "hcp:home:3.5": 5.75},
        )
