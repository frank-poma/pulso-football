"""Shared match data and API responses for Vercel and the local launcher."""

import datetime as dt
import gzip
import json
import logging
import re
import time

from src.storage import DATA, read
from src.providers.sync import now, summary
from src.odds import model_price
from src.models.model import Model
from src.providers.ball import replay
from src.features.player_history import index_appearances, attach_appearances
from src.providers.portraits import portrait, attach
from src.live import Tracker, recent, elapsed

tracker = Tracker()


class Feed:
    def __init__(self):
        self.db = read(DATA / "calendar.json", {})
        self.history = read(DATA / "history.json", {})
        self.model = Model(self.db, self.history)
        self.appearances = index_appearances(self.db, self.history)
        self.coaches = read(DATA / "coaches.json", {})
        self.squads = read(DATA / "squads.json", {})
        self.allowed_faces = {i for team in self.squads.values() for i in team}
        self.completed = {
            m["id"]: m for m in self.db["events"] if m["status"] == "post"
        }
        self.upcoming = {
            m["id"]: {**m, **self.model.predict(m)}
            for m in self.db["events"]
            if recent(m)
        }
        for m in self.upcoming.values():
            if m["status"] in ("in", "post"):
                m["live"] = dict(
                    label="Final" if m["status"] == "post" else "En juego",
                    minute=None,
                    score=[m["hg"], m["ag"]],
                    stats=[{}, {}],
                    moments=[],
                    checked=self.db["updated"],
                    available=False,
                )
        self.live = {}
        self.backtest = self.model.backtest(
            max(m["season"] for m in self.db["events"] if m["status"] == "post")
        )

    def list(self):
        return dict(
            validation=self.backtest,
            updated=self.db["updated"],
            teams=self.db["teams"],
            events=[tracker.results.get(i, m) for i, m in self.upcoming.items()],
        )

    def detail(self, i):
        m = self.upcoming[i]
        if i in tracker.lineups:
            live = tracker.lineups[i]
        elif m["status"] == "post":
            live = self.history.get(i, {})
        elif -7200 < elapsed(m) < 14400:
            last, live = self.live.get(i, (0, {}))
            if time.time() - last > 90:
                try:
                    live = summary(m)
                except Exception:
                    logging.exception("Feed refresh failed")
                self.live[i] = (time.time(), live)
        else:
            live = {}
        confirmed = {
            t: s for t, s in live.items() if sum(bool(p[3]) for p in s["players"]) == 11
        }
        result = attach(
            self.model.detail(m, self.history, self.coaches, confirmed), self.squads
        )
        return attach_appearances(result, self.appearances, m["date"])


feed = Feed()


def prediction(db, query):
    """Price the current 1X2 snapshot without altering the model or provider offers."""
    ids = query.get("id", [])
    margins = query.get("margin", ["0"])
    if len(ids) != 1 or not re.fullmatch(r"[0-9]{1,20}", ids[0]):
        return 400, {"error": "Indica un único id de partido."}
    if len(margins) != 1 or not re.fullmatch(r"[0-9]{1,2}(?:[.][0-9]{1,3})?", margins[0]):
        return 400, {"error": "El margen debe estar entre 0 y 99,999 por ciento."}
    match_id = ids[0]
    if match_id not in db.upcoming:
        return 404, {"error": "Partido no encontrado."}
    match = tracker.results.get(match_id, db.upcoming[match_id])
    live = match.get("live") or {}
    if match["status"] == "in" and live.get("available"):
        age = (now() - dt.datetime.fromisoformat(live["checked"])).total_seconds()
        valid = -5 <= age <= 95
    else:
        valid = match["status"] == "pre" and elapsed(match) < 0
    if not valid or min(match["samples"]) < 3:
        return 409, {"error": "Sin pronóstico vigente para este partido."}

    margin = float(margins[0])
    return 200, {
        "id": match_id,
        "status": match["status"],
        "updated": live.get("checked", db.db["updated"]),
        "marginPct": margin,
        "outcomes": {
            key: {
                "probabilityPct": prob,
                "fairOdds": model_price(prob),
                "simulatedOdds": model_price(prob, margin),
            }
            for key, prob in zip(("home", "draw", "away"), match["p"])
        },
    }


def api_response(path, accept_gzip=False, query=None):
    db = feed
    if re.fullmatch(r"/api/portrait/\d+", path):
        pid = path.split("/")[-1]
        image = portrait(pid) if pid in db.allowed_faces else None
        return (200 if image else 204), {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=604800" if image else "max-age=600",
        }, image or b""

    headers = {"Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8"}
    match_id = path.split("/")[-1]
    status = 200
    if path == "/api/predict":
        status, result = prediction(db, query or {})
    elif path == "/api/fixtures":
        result = db.list()
    elif re.fullmatch(r"/api/actions/\d+", path) and match_id in db.completed:
        m = db.completed[match_id]
        try:
            result = dict(game=m, actions=replay(m["l"], m["id"], m["h"], m["a"]))
        except Exception:
            logging.exception("Replay unavailable")
            return 502, headers, b'{"error":"Replay unavailable"}'
    elif re.fullmatch(r"/api/fixtures/\d+", path) and match_id in db.upcoming:
        result = db.detail(match_id)
    else:
        return 404, headers, b'{"error":"Not found"}'
    body = json.dumps(result, separators=(",", ":"), ensure_ascii=False).encode()
    if accept_gzip:
        body = gzip.compress(body, compresslevel=3)
        headers["Content-Encoding"] = "gzip"
    return status, headers, body
