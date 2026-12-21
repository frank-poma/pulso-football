"""Conservative matching across the two providers, scoped to one club."""

import re, unicodedata, time, threading
from src.providers.sync import get
from src.storage import DATA

CACHE = DATA / "portraits"
CACHE.mkdir(exist_ok=True)
missing = {}
lock = threading.BoundedSemaphore(5)


def normalized(name):
    name = name.casefold().translate(str.maketrans("øłđðı", "olddi"))
    return re.findall(
        "[a-z]+", unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    )


def match_player(squad, p):
    name = normalized(p[1])
    if not name:
        return
    names = {i: normalized(v[0]) for i, v in squad.items()}
    exact = [i for i, n in names.items() if name == n]
    if len(exact) == 1:
        return exact[0]
    same = [i for i, v in squad.items() if v[1] and v[1] == str(p[2])]
    if len(same) == 1:
        i = same[0]
        if any(len(x) >= 3 for x in set(name) & set(names[i])) or "".join(
            name
        ) == "".join(names[i]):
            return i


def attach(result, squads):
    for s in result["sides"]:
        lineup = s.get("lineup")
        if not lineup:
            continue
        squad = squads.get(s["team"], {})
        s["faces"] = {p[0]: match_player(squad, p) for p in lineup["players"] if p[3]}
    return result


def portrait(i):
    path = CACHE / (i + ".png")
    if path.exists():
        return path.read_bytes()
    if missing.get(i, 0) > time.time():
        return
    with lock:
        try:
            data = get(
                "https://images.fotmob.com/image_resources/playerimages/" + i + ".png"
            )
            if data.startswith(b"\x89PNG") and len(data) < 1_500_000:
                temp = path.with_suffix("." + str(threading.get_ident()) + ".tmp")
                temp.write_bytes(data)
                temp.replace(path)
                return data
        except Exception:
            pass
        missing[i] = time.time() + 900
