"""Index previous games and valid shots by team and competition."""

from collections import defaultdict


class TeamForm:
    def __init__(self, db, history=None):
        self.shots = {}
        for game, sides in (history or {}).items():
            for team, side in sides.items():
                stats = side.get("stats", {})
                try:
                    total, on_target = (
                        float(stats["totalShots"]),
                        float(stats["shotsOnTarget"]),
                    )
                except (KeyError, TypeError, ValueError):
                    continue
                if 0 <= on_target <= total <= 100:
                    self.shots[game, team] = (total, on_target)

        self.games = defaultdict(list)
        self.leagues = defaultdict(list)
        for m in db["events"][::-1]:
            if m["status"] != "post":
                continue
            for t in [m["h"], m["a"]]:
                self.games[t].append(m)
            self.leagues[m["l"]].append(m)

    def previous(self, m, t):
        return [
            e
            for e in self.games[t]
            if e["date"] < m["date"] and e["l"] == m["l"] and e["season"] == m["season"]
        ]
