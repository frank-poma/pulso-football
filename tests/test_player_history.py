from unittest import TestCase
from src.features.player_history import minutes, index_appearances, attach_appearances


class TestPlayers(TestCase):
    def test_minutes(self):
        changes = dict(starter=False, exited=True, changes=["46'", "79'"], sentOff=[])
        self.assertEqual(minutes(changes), 33)
        self.assertEqual(minutes(dict(changes, changes=[])), None)
        self.assertEqual(minutes(dict(changes, starter=True, sentOff=["45'+3"])), 45)

    def test_last_five_exclude_current_and_did_not_play(self):
        events = [
            dict(
                id=str(i),
                status="post",
                date=str(i),
                l="eng.1",
                h="a",
                a="b",
                hg=1,
                ag=0,
            )
            for i in range(9)
        ]
        player = ["p", "Ana", 9, 0, 1, 3, 0, "SUB"]
        history = {
            str(i): {"b": {"players": [player] if i != 5 else []}} for i in range(9)
        }
        records = index_appearances({"events": events}, history)
        result = {"sides": [{"lineup": {"players": [["p", "Ana", 9, 1]]}}]}
        games = attach_appearances(result, records, "8")["sides"][0]["recentPlayers"][
            "p"
        ]
        self.assertEqual([m["id"] for m in games], list("76432"))
        self.assertEqual(games[0]["stats"]["totalGoals"], 1)
        self.assertFalse(games[0]["starter"])
