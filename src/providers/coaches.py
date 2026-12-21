import datetime as dt, json, re, time, concurrent.futures as cf
from src.providers.sync import get, now
from src.storage import BASE, DATA, read, save


def refresh(*, limit=None):
    file = DATA / "coaches.json"
    coaches = read(file, {})
    squads_file = DATA / "squads.json"
    squads = read(squads_file, {})

    def due(team):
        return not (
            team in squads
            and team in coaches
            and "source" in coaches[team]
            and (now() - dt.datetime.fromisoformat(coaches[team]["updated"])).days < 3
        )

    def coach(pair):
        team, path = pair
        time.sleep(1.2)
        try:
            html = get("https://www.fotmob.com" + path).decode()
            j = json.loads(re.search(r"__NEXT_DATA__.*?>(.*?)</script", html).group(1))[
                "props"
            ]["pageProps"]["fallback"]["team-" + path.split("/")[2]]
            players = [
                p
                for group in (j["squad"]["squad"] or [])
                if group["title"] != "coach"
                for p in group["members"]
            ]
            last_lineup = j["overview"].get("lastLineupStats") or {}
            players.extend(
                last_lineup.get("starters", []) + last_lineup.get("subs", [])
            )
            if players:
                squads[team] = {
                    str(p["id"]): [p["name"], str(p.get("shirtNumber") or "")]
                    for p in players
                    if p.get("id") and p.get("name")
                }
            roster = next(
                (
                    x["members"]
                    for x in (j["squad"]["squad"] or [])
                    if x["title"] == "coach"
                ),
                [],
            )
            previous = [
                c
                for c in j["overview"].get("coachHistory", [])
                if c["season"] == j["details"]["latestSeason"]
            ]
            last = (j["overview"].get("lastLineupStats") or {}).get("coach")
            if roster:
                c, source = roster[0], "Plantilla"
            elif last:
                c, source = last, "Última alineación"
            elif previous:
                c, source = previous[-1], "Registro de temporada"
            else:
                return
            name = c["name"]
            record = next(
                (
                    v
                    for v in previous[::-1]
                    if v["id"] == c["id"] and v["leagueId"] in {47, 87, 54, 55, 42}
                ),
                None,
            )
            print(team, j["details"]["name"], name, flush=True)
            coaches[team] = {
                "name": name,
                "updated": now().isoformat(),
                "source": source,
                "record": record,
            }
        except Exception as e:
            print("Error", team, e, flush=True)

    clubs = read(BASE / "data" / "clubs.json", {})
    pending = [(team, path) for team, path in clubs.items() if due(team)]
    with cf.ThreadPoolExecutor(2) as pool:
        for i, _ in enumerate(pool.map(coach, pending[:limit])):
            if i % 10 == 9:
                save(squads_file, squads.copy())
    save(file, coaches)
    save(squads_file, squads)


if __name__ == "__main__":
    refresh()
