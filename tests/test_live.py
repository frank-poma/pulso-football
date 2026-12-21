import unittest
from unittest.mock import patch
import datetime as dt
import json
from types import SimpleNamespace
from src.live import forecast, clock, snapshot, Tracker
from src.providers.sync import now
from src.providers.portraits import match_player
from src.models.poisson import probabilities


class LiveTests(unittest.TestCase):
    def setUp(self):
        self.game = dict(
            id="777",
            l="eng.1",
            h="10",
            a="20",
            date=(now() - dt.timedelta(minutes=30)).isoformat(),
            status="pre",
            **probabilities(1.5, 1.2),
        )
        self.board = dict(
            id="777",
            competitors=[dict(id="20", score="0"), dict(id="10", score="1")],
            status=dict(
                type=dict(state="in", name="STATUS_IN_PROGRESS"), displayClock="32'"
            ),
        )
        self.summary = dict(
            boxscore={
                "teams": [
                    {
                        "team": {"id": "10"},
                        "statistics": [
                            dict(name="possessionPct", displayValue="62.5%"),
                            dict(name="shotsOnTarget", displayValue="3"),
                        ],
                    }
                ]
            },
            keyEvents=[
                dict(
                    team={"id": "10"},
                    scoringPlay=True,
                    clock={"displayValue": "21'"},
                    participants=[{"athlete": {"displayName": "Jugador"}}],
                )
            ],
        )

    def test_clock(self):
        self.assertEqual(clock({"type": {"name": "STATUS_HALFTIME"}}), ("Descanso", 45))
        self.assertEqual(clock({"displayClock": "45'+2'"}), ("45+2′", 45))
        self.assertEqual(clock({"displayClock": "90'+7'"}), ("90+7′", 90))
        self.assertIsNone(
            clock({"type": {"name": "STATUS_SUSPENDED"}, "clock": 333})[1]
        )
        self.assertIsNone(clock({"period": 3, "clock": 5555})[1])

    def test_score_and_remaining_time(self):
        def run(minute, pair, stats=({}, {})):
            return forecast(self.game, minute, pair, stats)

        self.assertEqual(run(0, [0, 0])["p"], self.game["p"])
        self.assertGreater(run(76, [1, 0])["p"][0], run(30, [1, 0])["p"][0])
        self.assertEqual(run(72, [1, 1])["btts"], 100)
        self.assertEqual(run(60, [1, 2])["over"], 100)
        self.assertLess(
            run(56, [0, 0], [{"redCards": 1}, {}])["homeMore"],
            run(56, [0, 0])["homeMore"],
        )
        self.assertGreater(
            run(56, [0, 0], [{"totalShots": 18, "shotsOnTarget": 9}, {}])["homeMore"],
            run(56, [0, 0])["homeMore"],
        )
        for minute in [0, 20, 45, 75, 89]:
            for h in range(6):
                for a in range(6):
                    pred = run(minute, [h, a])
                    self.assertEqual(sum(pred["p"]), 100)
                    self.assertTrue(
                        all(
                            0 <= n <= 100
                            for n in pred["p"] + [pred["btts"], pred["over"]]
                        )
                    )
        self.assertIsNone(run(90, [1, 0]))
        self.assertIsNone(run(None, [1, 0]))

    def test_snapshot(self):
        result = snapshot(self.game, self.board, self.summary, now().isoformat())
        self.assertEqual(result["live"]["score"], [1, 0])
        self.assertEqual(result["live"]["stats"][0]["possessionPct"], 62.5)
        self.assertEqual(result["live"]["moments"][0]["label"], "Gol")
        self.assertEqual(result["live"]["moments"][0]["name"], "Jugador")
        self.assertEqual(result["live"]["pre"]["p"], self.game["p"])
        self.assertEqual(result["live"]["stats"][1], {})
        self.assertTrue(result["live"]["available"])

    def test_live_prices_require_matching_score(self):
        self.game["offer"] = {"prices": {"0": 3.0}}
        teams = [
            dict(id="10", homeAway="home", score="1"),
            dict(id="20", homeAway="away", score="0"),
        ]
        self.summary["header"] = {"competitions": [{**self.board, "competitors": teams}]}
        self.summary["odds"] = [{
            "provider": {"name": "Example"},
            "moneyline": {"home": {"live": {"odds": "-125"}}},
        }]
        stamp = now().isoformat()
        result = snapshot(self.game, self.board, self.summary, stamp)
        self.assertTrue(result["offer"]["live"])
        self.assertEqual(result["offer"]["prices"], {"0": 1.8})
        teams[0]["score"] = "2"
        self.assertIsNone(snapshot(self.game, self.board, self.summary, stamp)["offer"])

    def test_refresh_through_full_time(self):
        tracker = Tracker()

        def request(url):
            if "summary?" in url:
                return json.dumps(self.summary)
            events = (
                [dict(id="777", competitions=[self.board], status=self.board["status"])]
                if "eng.1/" in url
                else []
            )
            return json.dumps(dict(events=events))

        with patch("src.live.get", side_effect=request):
            feed = SimpleNamespace(upcoming={"777": self.game})
            tracker.update(feed)
            self.assertEqual(tracker.results["777"]["live"]["label"], "32′")
            self.board["status"]["displayClock"] = "76'"
            self.board["competitors"][0]["score"] = "1"
            tracker.update(feed)
            self.assertEqual(tracker.results["777"]["btts"], 100)
            self.board["status"]["type"]["state"] = "post"
            tracker.update(feed)
            self.assertFalse(tracker.results["777"]["live"]["available"])

    def test_face(self):
        squad = {"5": ["Martin Ødegaard", "8"]}
        self.assertEqual(match_player(squad, ["0", "Martin Odegaard", "8"]), "5")
        self.assertIsNone(match_player(squad, ["0", "Otro Jugador", "8"]))


if __name__ == "__main__":
    unittest.main()
