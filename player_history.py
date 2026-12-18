"""Index actual appearances across the five competitions by ESPN athlete ID."""

from collections import defaultdict
import re


def minutes(event):
    def clock(label):
        found = re.match(r"(\d+)", str(label))
        return min(90, int(found.group(1))) if found else None

    changes = event["changes"]
    start = 0 if event["starter"] else (clock(changes[0]) if changes else None)
    finish = 90
    if event["sentOff"]:
        finish = clock(event["sentOff"][0])
    elif event["exited"]:
        if len(changes) < (1 if event["starter"] else 2):
            return None
        finish = clock(changes[-1])
    if start is None or finish is None or finish < start:
        return None
    return finish - start


def index_appearances(calendar, history):
    records = defaultdict(list)
    for match in reversed(calendar["events"]):
        if match["status"] != "post":
            continue
        for team, lineup in history.get(match["id"], {}).items():
            for player in lineup["players"]:
                pid = player[0]
                metrics = lineup.get("individual", {}).get(pid)
                stats = (
                    metrics["stats"]
                    if metrics
                    else {
                        "totalGoals": player[4],
                        "totalShots": player[5],
                        "goalAssists": player[6],
                    }
                )
                records[pid].append(
                    dict(
                        id=match["id"],
                        team=team,
                        competition=match["l"],
                        date=match["date"],
                        home=match["h"],
                        away=match["a"],
                        result=[match["hg"], match["ag"]],
                        starter=bool(player[3]),
                        position=player[7],
                        stats=stats,
                        minutes=minutes(metrics) if metrics else None,
                        changes=metrics["changes"] if metrics else [],
                        sentOff=metrics["sentOff"] if metrics else [],
                    )
                )
    return records


def attach_appearances(result, records, cutoff):
    for side in result["sides"]:
        side["recentPlayers"] = {
            p[0]: [row for row in records.get(p[0], []) if row["date"] < cutoff][:5]
            for p in (side.get("lineup") or {}).get("players", [])
            if p[3]
        }
    return result
