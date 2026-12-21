"""Located ESPN events. Both sides attack towards x=100 in the provider data."""

from functools import lru_cache
import json
from src.providers.sync import API, get

LABELS = {
    "foul": "Falta",
    "handball": "Mano",
    "shot-blocked": "Tiro bloqueado",
    "shot-on-target": "Tiro a puerta",
    "shot-off-target": "Tiro fuera",
    "shot-hit-woodwork": "Tiro al poste",
    "corner-awarded": "Córner",
    "throw-in": "Saque de banda",
    "free-kick": "Tiro libre",
    "offside": "Fuera de juego",
    "goal": "Gol",
    "own-goal": "Autogol",
    "penalty---scored": "Gol de penalti",
    "penalty---missed": "Penalti fallado",
    "penalty---saved": "Penalti detenido",
    "goal-kick": "Saque de meta",
    "save": "Parada",
}


def point(event, away, suffix=""):
    try:
        x, y = [float(event["fieldPosition" + suffix + axis]) for axis in "XY"]
    except (KeyError, TypeError, ValueError):
        return
    if not (0 <= x <= 100 and 0 <= y <= 100):
        return
    # Fixed orientation: home attacks right, away left. Positive provider Y is up.
    return [round(100 - x if away else x, 2), round(y if away else 100 - y, 2)]


def actions(doc, home, away):
    teams = {}
    for comp in doc.get("header", {}).get("competitions", []):
        for entry in comp.get("competitors", []):
            team = entry.get("team", {})
            for key in ("displayName", "shortDisplayName", "name"):
                if team.get(key):
                    teams[team[key]] = str(team.get("id", entry.get("id")))
    events = {}
    for event in [
        *doc.get("keyEvents", []),
        *(e.get("play") or {} for e in doc.get("commentary", [])),
    ]:
        team = event.get("team") or {}
        side = str(team.get("id") or teams.get(team.get("displayName")))
        if side not in (home, away) or not event.get("id"):
            continue
        start = point(event, side == away)
        if not start:
            continue
        clock = event.get("clock") or {}
        kind = (event.get("type") or {}).get("type", "")
        label = LABELS.get(kind, "Gol" if event.get("scoringPlay") else "Jugada")
        people = event.get("participants") or [{}]
        item = dict(
            id=str(event["id"]),
            team=side,
            start=start,
            end=point(event, side == away, "2")
            if kind.startswith(("shot", "penalty"))
            or kind in ("goal", "own-goal")
            or event.get("scoringPlay")
            else None,
            label=label,
            player=people[0].get("athlete", {}).get("displayName", ""),
            clock=clock.get("displayValue", ""),
            at=event.get("wallclock", ""),
        )
        events[item["id"]] = item
    return (
        sorted(events.values(), key=lambda a: a["at"])
        if all(a["at"] for a in events.values())
        else list(events.values())
    )


@lru_cache(maxsize=80)
def replay(league, match, home, away):
    doc = json.loads(get(API + league + "/summary?event=" + match))
    return actions(doc, home, away)
