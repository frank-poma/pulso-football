from unittest import TestCase
from src.providers.ball import actions


class ActionTests(TestCase):
    def setUp(self):
        self.play = dict(
            id="41",
            team={"displayName": "Visitante"},
            type={"type": "shot-on-target"},
            fieldPositionX=80,
            fieldPositionY=30,
            fieldPosition2X=100,
            fieldPosition2Y=53,
            clock={"displayValue": "21'"},
        )
        self.doc = {
            "header": {
                "competitions": [
                    {"competitors": [{"team": {"id": "2", "displayName": "Visitante"}}]}
                ]
            },
            "commentary": [{"play": self.play}, {"play": self.play}, {}],
        }

    def test_coordinates_and_duplicates(self):
        events = actions(self.doc, "1", "2")
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["team"], "2")
        self.assertEqual(events[0]["start"], [20, 30])
        self.assertEqual(events[0]["end"], [0, 53])
        self.play["team"] = {"id": "1"}
        self.assertEqual(actions(self.doc, "1", "2")[0]["start"], [80, 70])

    def test_no_fake_positions(self):
        self.assertEqual(actions({}, "1", "2"), [])
        for number in [None, -1, "NaN", 150]:
            self.play["fieldPositionY"] = number
            self.assertEqual(actions(self.doc, "1", "2"), [])
        self.play["fieldPositionY"] = 0
        self.play["team"] = {"id": "3"}
        self.assertEqual(actions(self.doc, "1", "2"), [])

    def test_shot_vs_set_piece(self):
        self.play["type"] = {"type": "corner-awarded"}
        self.assertIsNone(actions(self.doc, "1", "2")[0]["end"])
        self.play["type"] = {"type": "goal"}
        self.assertEqual(actions(self.doc, "1", "2")[0]["end"], [0, 53])
