import datetime as dt
import json
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from src import service
from src.odds import model_price


class TestPrediction(TestCase):
    def setUp(self):
        self.game = dict(
            id="123", date="2099-01-01T00:00:00Z", status="pre",
            samples=[10, 9], p=[60, 21, 19],
        )
        feed = SimpleNamespace(upcoming={"123": self.game}, db={"updated": "today"})
        self.enterContext(patch.object(service, "feed", feed))
        self.live = self.enterContext(patch.object(service.tracker, "results", {}))

    def get(self, **query):
        code, _, body = service.api_response("/api/predict", query=query)
        return code, json.loads(body)

    def test_odds(self):
        self.assertEqual(model_price(60), 1.667)
        self.assertEqual(model_price(60, 15), 1.449)
        self.assertEqual(model_price(60, 17), 1.425)
        for p in [0, 100, -1, 101, float("nan")]:
            self.assertIsNone(model_price(p))
        self.assertIsNone(model_price(95, 10))

    def test_margin_does_not_change_predictions(self):
        status, plain = self.get(id=["123"])
        self.assertEqual(status, 200)
        _, adjusted = self.get(id=["123"], margin=["5"])
        for name, base in plain["outcomes"].items():
            other = adjusted["outcomes"][name]
            self.assertEqual(base["probabilityPct"], other["probabilityPct"])
            self.assertEqual(base["fairOdds"], other["fairOdds"])
            self.assertEqual(base["fairOdds"], base["simulatedOdds"])
            self.assertLess(other["simulatedOdds"], base["fairOdds"])

    def test_invalid_parameters(self):
        self.assertEqual(self.get()[0], 400)
        self.assertEqual(self.get(id=["1", "2"])[0], 400)
        self.assertEqual(self.get(id=["999"])[0], 404)
        for invalid in [[""], ["-1"], ["NaN"], ["10", "20"], ["100"]]:
            self.assertEqual(self.get(id=["123"], margin=invalid)[0], 400)

    def test_closed_and_insufficient_history(self):
        self.game["samples"] = [2, 3]
        self.assertEqual(self.get(id=["123"])[0], 409)
        self.game.update(samples=[9, 10], status="post")
        self.assertEqual(self.get(id=["123"])[0], 409)

    def test_live_snapshot_must_be_current(self):
        stamp = service.now()
        live = dict(available=True, checked=stamp.isoformat())
        self.live["123"] = dict(self.game, status="in", p=[20, 10, 70], live=live)
        self.assertEqual(self.get(id=["123"])[1]["outcomes"]["home"]["probabilityPct"], 20)
        live["checked"] = (stamp - dt.timedelta(seconds=100)).isoformat()
        self.assertEqual(self.get(id=["123"])[0], 409)
