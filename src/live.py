"""ESPN match-day scores and in-play estimates for the 90-minute markets."""

from concurrent.futures import ThreadPoolExecutor
from math import exp
import json, datetime as dt, time, re, logging
from src.providers.sync import API, LEAGUES, get, now, parse_lineups
from src.models.poisson import probabilities
from src.odds import quotes
from src.providers.ball import actions

FIELDS = (
    "possessionPct",
    "totalShots",
    "shotsOnTarget",
    "wonCorners",
    "yellowCards",
    "redCards",
    "foulsCommitted",
    "saves",
    "totalPasses",
    "offsides",
)


def clock(status):
    typ = status.get("type", {})
    name = typ.get("name", "")
    if typ.get("state") == "post":
        return "Final", None
    if "HALFTIME" in name or "HALF_TIME" in name:
        return "Descanso", 45
    if any(s in name for s in ["SUSPEND", "DELAY", "INTERRUPT", "ABANDON"]):
        return "Pausado", None
    if "SHOOTOUT" in name or "PENALTY" in name:
        return "Penaltis", None
    if int(status.get("period") or 0) > 2 or "EXTRA_TIME" in name:
        return "Prórroga", None
    for label in (
        status.get("displayClock"),
        typ.get("shortDetail"),
        typ.get("detail"),
    ):
        if not label:
            continue
        found = re.fullmatch(
            r"(\d{1,3})['’′]?(?:\s*\+\s*(\d+)['’′]?)?", str(label).strip()
        )
        if found:
            minute, added = found.groups()
            return minute + ("+" + added if added else "") + "′", int(minute)
    if status.get("clock") is not None:
        minute = int(float(status["clock"]) // 60)
        return str(minute) + "′", minute
    return "En juego", None


def stats_for(box):
    data = {}
    for item in box.get("statistics", []):
        if item.get("name") not in FIELDS:
            continue
        try:
            v = float(str(item.get("displayValue", item.get("value"))).strip("%"))
            if 0 <= v < 10000:
                data[item["name"]] = int(v) if v.is_integer() else round(v, 1)
        except (ValueError, TypeError):
            continue
    return data


def moments(doc):
    items = []
    for e in doc.get("keyEvents", []):
        kind = e.get("type", {}).get("type", "")
        label = (
            "Gol"
            if e.get("scoringPlay")
            else "Roja"
            if "red-card" in kind or "second-yellow" in kind
            else "Amarilla"
            if "yellow-card" in kind
            else "Cambio"
            if kind == "substitution"
            else None
        )
        if not label:
            continue
        names = [
            v.get("athlete", {}).get("displayName", "")
            for v in e.get("participants", [])
        ]
        items.append(
            dict(
                label=label,
                team=e.get("team", {}).get("id"),
                name=" / ".join(names[: 2 if label == "Cambio" else 1]),
                clock=e.get("clock", {}).get("displayValue", ""),
            )
        )
    return sorted(
        items,
        key=lambda it: sum(int(s) for s in re.findall(r"\d+", it["clock"])),
        reverse=True,
    )


def forecast(base, minute, score, stats):
    """Remaining goals use time exposure, capped shot pace and red-card adjustments."""
    if minute is None or not 0 <= minute < 90:
        return None
    weights = []
    for i, rate in enumerate(base["goals"]):
        own, other = stats[i], stats[1 - i]
        factor = 1
        if minute >= 10 and all(k in own for k in ("totalShots", "shotsOnTarget")):
            pace = (
                (own["shotsOnTarget"] * 0.26 + own["totalShots"] * 0.035) * 90 / minute
            )
            factor += min(0.30, minute / 180) * (
                max(0.35, min(2, pace / max(0.5, rate))) - 1
            )
        diff = other.get("redCards", 0) - own.get("redCards", 0)
        factor *= 1.22 ** max(-2, min(2, diff))
        weights.append(min(5, rate * (90 - minute) / 90 * factor))
    x, y = weights
    h, a = score
    result = probabilities(x, y, h, a)
    remaining = x + y
    result.update(
        extra=round(100 * (1 - exp(-remaining))),
        homeMore=round(100 * (1 - exp(-x))),
        awayMore=round(100 * (1 - exp(-y))),
    )
    return result


def snapshot(m, board, doc, stamp):
    info = (doc.get("header", {}).get("competitions") or [{}])[0]
    if str(info.get("id")) != m["id"]:
        info = {}
    if board and str(board.get("id")) != m["id"]:
        return
    state = board.get("status", {}).get("type", {}).get("state")
    detail_state = info.get("status", {}).get("type", {}).get("state")
    if detail_state == "post" or state not in ("in", "post") and detail_state == "in":
        board = info
        state = detail_state
    if state not in ("in", "post"):
        return
    teams = [m["h"], m["a"]]
    competitors = {str(c["id"]): c for c in board["competitors"]}
    score = [int(competitors[t]["score"]) for t in teams]
    label, minute = clock(board["status"])
    boxes = {
        str(t["team"]["id"]): stats_for(t)
        for t in doc.get("boxscore", {}).get("teams", [])
    }
    stats = [boxes.get(t) or stats_for(competitors[t]) for t in teams]
    valid = state == "in" and not any(
        label == v for v in ["Pausado", "Prórroga", "Penaltis"]
    )
    pre = {k: m[k] for k in ("p", "over", "btts", "goals")}
    pred = forecast(pre, minute, score, stats) if valid else None
    live = dict(
        label=label,
        minute=minute,
        score=score,
        stats=stats,
        moments=moments(doc),
        actions=actions(doc, *teams),
        checked=stamp,
        available=bool(pred),
        pre=pre,
    )
    offer = None
    if pred and detail_state == "in":
        detail_teams = {
            str(c["id"]): c for c in info.get("competitors", [])
        }
        # The scoreboard and summary can temporarily disagree after a goal.
        if all(
            detail_teams.get(t, {}).get("homeAway") == side
            and str(detail_teams[t].get("score")) == str(goals)
            for t, side, goals in zip(teams, ("home", "away"), score)
        ):
            offer = quotes(doc.get("odds") or doc.get("pickcenter"), stamp, live=True)
            if offer:
                offer.update(live=True, score=score)
    return {
        **m,
        "offer": offer,
        **(pred or {}),
        "status": state,
        "hg": score[0],
        "ag": score[1],
        "live": live,
    }


def elapsed(m):
    return (
        now() - dt.datetime.fromisoformat(m["date"].replace("Z", "+00:00"))
    ).total_seconds()


def recent(m):
    return m["status"] in ("pre", "in") or (
        m["status"] == "post" and 0 <= elapsed(m) < 4 * 3600
    )


class Tracker:
    def __init__(self):
        self.results = {}
        self.lineups = {}
        self.due = {}

    def update(self, feed):
        candidates = feed.upcoming
        for i, m in list(self.results.items()):
            if i not in candidates or elapsed(m) > 4 * 3600 and m["status"] != "in":
                self.results.pop(i, None)
                self.lineups.pop(i, None)
        active = {
            (m["l"], m["date"][:10].replace("-", ""))
            for m in candidates.values()
            if (m["status"] != "post" and -90 < elapsed(m) < 4 * 3600)
            or m["status"] == "in"
        }
        for m in self.results.values():
            if m["status"] == "in":
                active.add((m["l"], m["date"][:10].replace("-", "")))
        # A daily-board check also catches kick-off times changed after the last calendar sync.
        today = now().strftime("%Y%m%d")
        for l in LEAGUES:
            if time.time() >= self.due.get(l, 0):
                active.add((l, today))
                self.due[l] = time.time() + 300
        if not active:
            return

        def scoreboard(pair):
            league, day = pair
            events = json.loads(get(API + league + "/scoreboard?dates=" + day)).get(
                "events", []
            )
            logging.info("ESPN %s %s returned %d events", league, day, len(events))
            return [
                (e["id"], e["competitions"][0])
                for e in events
                if e["id"] in candidates
                and e["status"]["type"]["state"] in ("in", "post")
            ]

        def load(pair):
            i, board = pair
            m = candidates[i]
            stamp = now().isoformat()
            doc = {}
            try:
                doc = json.loads(get(API + m["l"] + "/summary?event=" + i))
                lineup = parse_lineups(doc)
                if lineup:
                    self.lineups[i] = lineup
            except Exception:
                logging.exception("Live refresh failed")
            obj = snapshot(m, board, doc, stamp)
            if obj:
                previous = self.results.get(i, {}).get("live", {})
                if not obj["live"]["actions"] and previous.get("actions"):
                    obj["live"]["actions"] = previous["actions"]
                self.results[i] = obj

        with ThreadPoolExecutor(6) as pool:
            matches = {}
            for future in [pool.submit(scoreboard, pair) for pair in active]:
                try:
                    matches.update(future.result())
                except Exception:
                    logging.exception("Live refresh failed")
            for i, m in candidates.items():
                if (m["l"], m["date"][:10].replace("-", "")) not in active:
                    continue
                if (
                    m["status"] == "in"
                    or self.results.get(i, {}).get("status") == "in"
                    or (m["status"] == "pre" and 0 <= elapsed(m) < 3 * 3600)
                ):
                    matches.setdefault(i, {})
            for f in [
                pool.submit(load, pair)
                for pair in matches.items()
                if self.results.get(pair[0], {}).get("status") != "post"
            ]:
                try:
                    f.result()
                except Exception:
                    logging.exception("Live refresh failed")

    def run(self, get_feed):
        while True:
            start = time.monotonic()
            try:
                self.update(get_feed())
            except Exception:
                logging.exception("Live refresh failed")
            interval = (
                15 if any(e["status"] == "in" for e in self.results.values()) else 30
            )
            time.sleep(max(1, interval - (time.monotonic() - start)))
