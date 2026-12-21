"""Local HTTP server. Production runs through api/pulso.py."""

import datetime as dt
import logging
import os
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from logging.handlers import RotatingFileHandler
from urllib.parse import parse_qs, urlsplit

from src import service
from src.providers.coaches import refresh
from src.providers.sync import calendar, history, now
from src.storage import BASE, DATA


def updater():
    while True:
        try:
            age = (
                now() - dt.datetime.fromisoformat(service.feed.db["updated"])
            ).total_seconds()
            if age > 1800:
                logging.info("Refreshing calendar at %s", now().isoformat())
                db = calendar()
                logging.info("Calendar refreshed")
                service.feed = service.Feed()
                history(db)
                refresh()
                service.feed = service.Feed()
        except Exception:
            logging.exception("Feed refresh failed")
        time.sleep(300)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kw):
        super().__init__(*args, directory=str(BASE / "dist"), **kw)

    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path
        if not path.startswith("/api/"):
            return super().do_GET()
        status, headers, body = service.api_response(
            path, "gzip" in self.headers.get("Accept-Encoding", ""),
            parse_qs(url.query, keep_blank_values=True),
        )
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
    threading.Thread(target=service.tracker.run, args=(lambda: service.feed,), daemon=True).start()
    ThreadingHTTPServer(
        ("0.0.0.0", int(os.getenv("PORT", 3000))), Handler
    ).serve_forever()
