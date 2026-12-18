"""Shot and goal strength model with independent Poisson scorelines. All inputs precede the fixture."""

from math import exp, factorial
from collections import defaultdict
from statistics import mean


def score(m, t):
    return (m["hg"], m["ag"]) if m["h"] == t else (m["ag"], m["hg"])


def probabilities(x, y, home_goals=0, away_goals=0):
    def mass(r):
        return [exp(-r) * r**k / factorial(k) for k in range(22)]

    p, q = [0] * home_goals + mass(x), [0] * away_goals + mass(y)
    home = sum(v * sum(q[:i]) for i, v in enumerate(p))
    draw = sum(a * b for a, b in zip(p, q))
    raw = [100 * home, 100 * draw, 100 * (1 - home - draw)]
    output = [int(r) for r in raw]
    for i in sorted(range(3), key=lambda k: output[k] - raw[k])[: 100 - sum(output)]:
        output[i] += 1
    total = x + y
    return dict(
        p=output,
        btts=round(100 * (1 - p[0]) * (1 - q[0])),
        over=round(
            100
            * (
                1
                - exp(-total)
                * sum(
                    total**k / factorial(k)
                    for k in range(max(0, 3 - home_goals - away_goals))
                )
            )
        ),
        goals=[round(x, 2), round(y, 2)],
    )


class Model:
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

    def predict(self, m, use_shots=True):
        matches = [a for a in self.leagues[m["l"]] if a["date"] < m["date"]][:300]
        h, a = [
            (sum(g[key] for g in matches) + 25 * prior) / (len(matches) + 25)
            for key, prior in [("hg", 1.55), ("ag", 1.25)]
        ]

        # Compare shot production to prior home/away averages for this competition.
        norms = {}
        for side, rate in [("h", h), ("a", a)] if use_shots else []:
            attempts = [
                self.shots[g["id"], g[side]]
                for g in matches
                if (g["id"], g[side]) in self.shots
            ]
            if len(attempts) >= 10:
                totals, targets = map(sum, zip(*attempts))
                if totals and targets:
                    norms[side] = (
                        rate * len(attempts) * 0.3 / totals,
                        rate * len(attempts) * 0.7 / targets,
                    )

        def production(g, side):
            goals = g[side + "g"]
            shots = self.shots.get((g["id"], g[side]))
            if not shots or side not in norms:
                return goals
            proxy = sum(x * w for x, w in zip(shots, norms[side]))
            return 0.5 * goals + 0.5 * proxy

        def strength(side):
            games = self.previous(m, m[side])[:15]
            attack = defense = ex_for = ex_against = 6
            for n, g in enumerate(games):
                home = g["h"] == m[side]
                w = 0.95**n * (1.25 if home == (side == "h") else 0.8)
                gf = production(g, "h" if home else "a")
                ga = production(g, "a" if home else "h")
                attack += gf * w
                defense += ga * w
                ex_for += (h if home else a) * w
                ex_against += (a if home else h) * w
            return attack / ex_for, defense / ex_against, len(games)

        hf, hd, nh = strength("h")
        af, ad, na = strength("a")
        return dict(
            **probabilities(min(h * (hf * ad) ** 0.8, 4), min(a * (af * hd) ** 0.8, 4)),
            samples=[nh, na],
        )

    def detail(self, m, history, coaches, live):
        def side(t, x):
            games = self.previous(m, t)
            lines = [
                (g, history[g["id"]][t])
                for g in games
                if history.get(g["id"], {}).get(t)
            ]
            metrics = {}
            for k in (
                "totalShots",
                "shotsOnTarget",
                "wonCorners",
                "possessionPct",
                "yellowCards",
                "foulsCommitted",
                "saves",
                "totalPasses",
            ):
                vals = [
                    float(d["stats"][k])
                    for g, d in lines[:5]
                    if k in d.get("stats", {})
                ]
                if vals:
                    metrics[k] = round(mean(vals), 1)
            if games:
                metrics["gf"], metrics["ga"] = [
                    round(mean(v), 2) for v in zip(*(score(g, t) for g in games[:5]))
                ]
            players = {}
            shapes = {}
            for n, (g, d) in enumerate(lines):
                f, b = score(g, t)
                shape = d["shape"]
                if shape:
                    stats = shapes.setdefault(shape, [0, 0, 0, 0, 0])
                    stats[0 if f > b else 1 if f == b else 2] += 1
                    stats[3] += f
                    stats[4] += b
                for i, name, num, pos, goals, shots, assists, _ in d["players"]:
                    p = players.setdefault(
                        i,
                        dict(
                            name=name,
                            games=0,
                            goals=0,
                            shots=0,
                            recent=0,
                            assists=0,
                            last=n,
                        ),
                    )
                    p["games"] += 1
                    p["goals"] += goals
                    p["shots"] += shots
                    p["assists"] += assists
                    if n < 5:
                        p["recent"] += goals
            club_rate = sum(score(g, t)[0] for g in games) / max(1, len(games))
            for p in players.values():
                # Baseline of 0.12 goals per appearance over four pseudo-appearances.
                rate = (p["goals"] + 0.48) / (p["games"] + 4)
                p["chance"] = round(
                    100
                    * (1 - exp(-rate * min(1.5, max(0.6, x / max(0.75, club_rate)))))
                )
                if p["games"] < 3 or p["last"] > 2:
                    p["chance"] = None
            lineup = live.get(t)
            confirmed = bool(lineup)
            if not lineup and lines:
                lineup = lines[0][1]
            return dict(
                team=t,
                form=games[:5],
                metrics=metrics,
                lineup=lineup,
                confirmed=confirmed,
                reference=lines[0][0] if lines else None,
                coverage=len(lines),
                coach=coaches.get(t),
                players=sorted(
                    players.values(),
                    key=lambda p: (p["goals"], p["recent"], p["shots"]),
                    reverse=True,
                )[:6],
                shapes=shapes,
            )

        prediction = self.predict(m)
        return dict(
            sides=[side(m[k], x) for k, x in zip("ha", prediction["goals"])],
            h2h=[
                g
                for g in self.games[m["h"]]
                if g["date"] < m["date"] and m["a"] in (g["h"], g["a"])
            ][:5],
        )

    def backtest(self, season):
        """Walk forward through completed matches. No later scores enter predict()."""
        records = []
        errors = {"baseline": [], "current": []}

        for games in self.leagues.values():
            for m in games:
                if m["season"] != season:
                    continue
                pred = self.predict(m)
                if min(pred["samples"]) < 3:
                    continue
                x, y = m["hg"], m["ag"]
                actual = [
                    x > y,
                    x == y,
                    x < y,
                    x * y > 0,
                    x + y > 2,
                    x + y <= 2,
                    x * y == 0,
                ]
                for method, forecast in [
                    ("baseline", self.predict(m, use_shots=False)),
                    ("current", pred),
                ]:
                    ps = forecast["p"] + [forecast["btts"], forecast["over"]]
                    err = [(v / 100 - outcome) ** 2 for v, outcome in zip(ps, actual)]
                    errors[method].append(
                        (
                            sum(err[:3]),
                            err[3],
                            err[4],
                            int(actual[ps[:3].index(max(ps[:3]))]),
                        )
                    )
                b, o = pred["btts"], pred["over"]
                estimates = pred["p"] + [b, o, 100 - o, 100 - b]
                idx = estimates.index(max(estimates))
                win = estimates.index(max(estimates[:3]))
                records.append(
                    [(estimates[k], int(actual[k])) for k in (idx, win, 3, 4)]
                )
        if not records:
            return None
        return dict(
            total=len(records),
            season=season,
            comparison={
                method: [round(mean(column), 5) for column in zip(*rows)]
                for method, rows in errors.items()
            },
            rows=[
                dict(
                    expected=round(mean(x for x, y in group), 1),
                    hits=sum(y for x, y in group),
                )
                for group in zip(*records)
            ],
        )
