from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import gzip, logging, sys
from logging.handlers import RotatingFileHandler
import datetime as dt, os, re, time, threading, json
from sync import BASE, DATA, calendar, history, read, summary, now
from coaches import refresh
from model import Model
from ball import replay
from player_history import index_appearances, attach_appearances
from portraits import portrait, attach
from live import Tracker, recent, elapsed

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


def updater():
    global feed
    while True:
        try:
            age = (
                now() - dt.datetime.fromisoformat(feed.db["updated"])
            ).total_seconds()
            if age > 1800:
                logging.info("Refreshing calendar at %s", now().isoformat())
                db = calendar()
                logging.info("Calendar refreshed")
                feed = Feed()
                history(db)
                refresh()
                feed = Feed()
        except Exception:
            logging.exception("Feed refresh failed")
        time.sleep(300)


def api_response(path, accept_gzip=False):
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
    if path == "/api/fixtures":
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
    return 200, headers, body


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kw):
        super().__init__(*args, directory=str(BASE / "dist"), **kw)

    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith("/api/"):
            return super().do_GET()
        status, headers, body = api_response(path, "gzip" in self.headers.get("Accept-Encoding", ""))
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    # The hosted launcher strips environment variables on wake. Use the same
    # managed, unauthenticated egress proxy and CA store as the Cloud shell.
    if "--cloud" in sys.argv:
        os.environ.setdefault("HTTPS_PROXY", "http://proxy:8080")
        os.environ.setdefault("HTTP_PROXY", "http://proxy:8080")
        os.environ.setdefault("SSL_CERT_FILE", "/etc/ssl/certs/ca-certificates.crt")
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        handlers=[
            RotatingFileHandler(DATA / "sync.log", maxBytes=256000, backupCount=1)
        ],
    )
    logging.info("Starting Pulso at %s", now().isoformat())
    threading.Thread(target=updater, daemon=True).start()
    threading.Thread(target=tracker.run, args=(lambda: feed,), daemon=True).start()
    ThreadingHTTPServer(
        ("0.0.0.0", int(os.getenv("PORT", 3000))), Handler
    ).serve_forever()
