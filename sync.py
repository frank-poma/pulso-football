"""Refresh the five calendars, recent team sheets and coaching staff."""

from pathlib import Path
import os
import tempfile
from prices import quotes
import datetime as dt, json, time, urllib.request as http, concurrent.futures as cf

BASE = Path(__file__).resolve().parent
BUNDLED = BASE / "data"
ON_VERCEL = os.environ.get("VERCEL") == "1"
# The deployed bundle is read-only. Each instance owns its writable copy.
DATA = Path(tempfile.mkdtemp(prefix="pulso-")) if ON_VERCEL else BUNDLED
LOGOS = BASE / "public/logos"
LEAGUES = ["eng.1", "esp.1", "ger.1", "ita.1", "uefa.champions"]
API = "https://site.api.espn.com/apis/site/v2/sports/soccer/"


def now():
    return dt.datetime.now(dt.timezone.utc)


def get(url):
    with http.urlopen(url, timeout=6 if ON_VERCEL else 28) as response:
        return response.read()


def save(file, obj):
    tmp = file.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False))
    tmp.replace(file)


def read(file, default):
    if ON_VERCEL and file.parent == DATA and not file.exists():
        file = BUNDLED / file.name
    return json.loads(file.read_text()) if file.exists() else default


def calendar():
    today = now()
    teams = {}
    fixtures = {}
    logos = {}
    for league in LEAGUES:
        for year in [today.year - 1, today.year, today.year + 1]:
            if (
                year < today.year
                and today.month > 6
                or year > today.year
                and today.month < 7
            ):
                continue
            j = json.loads(get(f"{API}{league}/scoreboard?dates={year}&limit=1000"))
            if not j.get("events") and year == today.year:
                raise ValueError("Calendario vacío " + league)
            logos[league] = j["leagues"][0]["logos"][0]["href"]
            for e in j["events"]:
                if e["season"]["year"] < today.year - (1 if today.month >= 7 else 2):
                    continue
                c = e["competitions"][0]
                st = e["status"]["type"]
                if st["state"] not in ("post", "in") and st["name"] not in [
                    "STATUS_SCHEDULED",
                    "STATUS_IN_PROGRESS",
                    "STATUS_HALFTIME",
                    "STATUS_FIRST_HALF",
                    "STATUS_SECOND_HALF",
                ]:
                    continue
                match = dict(
                    id=e["id"],
                    l=league,
                    date=e["date"],
                    season=e["season"]["year"],
                    stadium=c.get("venue", {}).get("fullName", ""),
                    status=st["state"],
                    timeValid=c.get("timeValid", True),
                )
                if st["state"] == "pre":
                    offer = quotes(c.get("odds"), today.isoformat())
                    if offer:
                        match["offer"] = offer
                for t in c["competitors"]:
                    team = t["team"]
                    i = t["id"]
                    side = t["homeAway"][0]
                    teams[i] = [
                        team["displayName"],
                        team.get("shortDisplayName"),
                        team.get("abbreviation"),
                    ]
                    logos[i] = team.get(
                        "logo", f"https://a.espncdn.com/i/teamlogos/soccer/500/{i}.png"
                    )
                    match[side] = i
                    if st["state"] != "pre":
                        match[side + "g"] = int(t.get("score") or 0)
                if "h" in match and "a" in match:
                    fixtures[e["id"]] = match
    events = sorted(fixtures.values(), key=lambda m: m["date"])
    result = dict(teams=teams, events=events, updated=today.isoformat())
    save(DATA / "calendar.json", result)

    if ON_VERCEL:
        return result

    def logo(pair):
        key, url = pair
        path = LOGOS / (key + ".png")
        if path.exists():
            return
        try:
            b = get(url)
            if b.startswith(b"\x89PNG"):
                path.write_bytes(b)
                built = BASE / "dist/logos"
                if built.exists():
                    (built / path.name).write_bytes(b)
        except Exception as e:
            print("Logo", key, e)

    with cf.ThreadPoolExecutor(4) as p:
        list(p.map(logo, logos.items()))
    return result


def summary(m):
    j = json.loads(get(API + m["l"] + "/summary?event=" + m["id"]))
    return parse_lineups(j)


def parse_lineups(j):
    result = {}
    for side in j.get("rosters", []):
        team = side["team"]["id"]
        players = []
        individual = {}
        for p in side.get("roster", []):
            stats = {v["name"]: int(v["value"]) for v in p.get("stats", [])}
            if (
                not p["starter"]
                and not p.get("subbedIn")
                and not stats.get("appearances")
            ):
                continue
            a = p["athlete"]
            individual[a["id"]] = dict(
                stats=stats,
                starter=bool(p["starter"]),
                entered=bool(p.get("subbedIn")),
                exited=bool(p.get("subbedOut")),
                changes=[
                    e.get("clock", {}).get("displayValue", "")
                    for e in p.get("plays", [])
                    if e.get("substitution")
                ],
                sentOff=[
                    e.get("clock", {}).get("displayValue", "")
                    for e in p.get("plays", [])
                    if e.get("redCard")
                ],
            )
            players.append(
                [
                    a["id"],
                    a["displayName"],
                    p.get("jersey", ""),
                    int(p.get("formationPlace") or 0) if p["starter"] else 0,
                    stats.get("totalGoals", 0),
                    stats.get("totalShots", 0),
                    stats.get("goalAssists", 0),
                    p.get("position", {}).get("abbreviation", ""),
                ]
            )
        if players:
            result[team] = dict(
                players=players, shape=side.get("formation", ""), individual=individual
            )
    for t in j.get("boxscore", {}).get("teams", []):
        if t["team"]["id"] in result:
            result[t["team"]["id"]]["stats"] = {
                k["name"]: k["displayValue"]
                for k in t.get("statistics", [])
                if k["name"]
                in [
                    "totalShots",
                    "shotsOnTarget",
                    "wonCorners",
                    "possessionPct",
                    "yellowCards",
                    "foulsCommitted",
                    "saves",
                    "totalPasses",
                ]
            }
    return result


def history(db, *, limit=None):
    f = DATA / "history.json"
    data = read(f, {})
    season = max(m["season"] for m in db["events"] if m["status"] == "post")
    queue = [
        m
        for m in db["events"][::-1]
        if m["status"] == "post"
        and m["season"] == season
        and (
            m["id"] not in data
            or any("individual" not in team for team in data[m["id"]].values())
        )
    ]
    queue = queue[:limit]
    print(len(queue), "pending", flush=True)

    def fetch(m):
        time.sleep(0.55)
        try:
            return m["id"], summary(m)
        except Exception as e:
            print(m["id"], e, flush=True)
            return m["id"], None

    with cf.ThreadPoolExecutor(4) as pool:
        for i, (key, v) in enumerate(pool.map(fetch, queue)):
            if v:
                data[key] = v
            if i % 15 == 0:
                save(f, data)
                print(i + 1, "processed", flush=True)
    save(f, data)


if __name__ == "__main__":
    db = calendar()
    history(db)
