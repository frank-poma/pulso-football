import unittest
from src.models.model import Model
from src.models.poisson import probabilities
from src.providers.sync import LEAGUES
from src.storage import DATA, LOGOS, read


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


class ShotModelTests(unittest.TestCase):
    def setUp(self):
        self.games = [
            dict(
                id=str(i),
                h="1",
                a="2",
                l="eng.1",
                season=2026,
                date=f"2026-01-{i:02}",
                status="post",
                hg=1,
                ag=1,
            )
            for i in range(1, 18)
        ]
        self.db = {"events": self.games}
        self.history = {
            g["id"]: {
                "1": {"stats": {"totalShots": 12, "shotsOnTarget": 4 if i < 10 else 8}}
            }
            for i, g in enumerate(self.games)
        }

    def test_norms_and_future(self):
        current = self.games[-2]
        model = Model(self.db, self.history)
        pred = model.predict(current)
        self.assertNotEqual(pred, model.predict(current, use_shots=False))
        for g in self.games[-2:]:
            self.history[g["id"]]["1"]["stats"]["shotsOnTarget"] = 0
        self.assertEqual(pred, Model(self.db, self.history).predict(current))
        early = self.games[9]
        self.assertEqual(model.predict(early), model.predict(early, use_shots=False))

    def test_comparison(self):
        comparison = Model(self.db, self.history).backtest(2026)["comparison"]
        for k in ("baseline", "current"):
            self.assertEqual(len(comparison[k]), 4)
            self.assertTrue(0 <= comparison[k][0] <= 2)
            self.assertTrue(all(0 <= v <= 1 for v in comparison[k][1:]))
