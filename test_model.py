import unittest
from model import Model, probabilities
from sync import read, DATA, LEAGUES, LOGOS


class TestModel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = read(DATA / "calendar.json", {})
        cls.model = Model(cls.db)

    def test_symmetry(self):
        p = probabilities(1.55, 1.55)
        self.assertLessEqual(abs(p["p"][0] - p["p"][2]), 1)
        self.assertEqual(probabilities(0, 0)["p"], [0, 100, 0])
        self.assertEqual(probabilities(0, 1)["btts"], 0)

    def test_no_future_data(self):
        game = [m for m in self.db["events"] if m["status"] == "post"][-25]
        earlier = Model(
            {"events": [m for m in self.db["events"] if m["date"] < game["date"]]}
        )
        self.assertEqual(earlier.predict(game), self.model.predict(game))

    def test_scope_and_probabilities(self):
        self.assertEqual(set(LEAGUES), {m["l"] for m in self.db["events"]})
        for m in self.db["events"]:
            if m["status"] != "pre":
                continue
            pred = self.model.predict(m)
            self.assertEqual(sum(pred["p"]), 100)
            for v in pred["p"] + [pred["btts"], pred["over"]]:
                self.assertTrue(0 <= v <= 100)
            for t in [m["h"], m["a"]]:
                self.assertTrue((LOGOS / (t + ".png")).exists())

    def test_lineups_and_totals(self):
        history = read(DATA / "history.json", {})
        for sides in history.values():
            for s in sides.values():
                if s["shape"]:
                    self.assertEqual(sum(map(int, s["shape"].split("-"))), 10)
                    self.assertEqual(sum(bool(p[3]) for p in s["players"]), 11)

    def test_backtest(self):
        season = max(m["season"] for m in self.db["events"] if m["status"] == "post")
        validation = self.model.backtest(season)
        if validation:
            for item in validation["rows"]:
                self.assertLessEqual(item["hits"], validation["total"])
