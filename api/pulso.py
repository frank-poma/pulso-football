"""Pulso's API in one Vercel Function, without a permanent worker."""
import asyncio
import base64
import datetime as dt
import gzip
import json
import logging
import threading
import time
from urllib.parse import parse_qs
from uuid import uuid4

from vercel.functions import RuntimeCache

from src import service
from src.providers.coaches import refresh
from src.providers.sync import calendar, history, now
from src.storage import DATA, ON_VERCEL, save

cache = RuntimeCache(namespace="pulso-football-v1", strict=True)
refresh_lock = threading.Lock()
live_lock = threading.Lock()
CACHE_TTL = 7 * 86400
next_refresh = 0
next_live = 0
initialized = False


def cache_feed(feed):
    # Publish the manifest last. Readers never combine concurrent refreshes.
    data = {
        "calendar": feed.db,
        "history": feed.history,
        "coaches": feed.coaches,
        "squads": feed.squads,
    }
    compressed = gzip.compress(json.dumps(data, separators=(",", ":")).encode(), 4)
    encoded = base64.b64encode(compressed).decode()
    version = uuid4().hex
    keys = []
    # Vercel Runtime Cache has a 2 MB limit per entry.
    for offset in range(0, len(encoded), 1500000):
        key = f"{version}-{offset}"
        cache.set(key, encoded[offset : offset + 1500000], {"ttl": CACHE_TTL})
        keys.append(key)
    cache.set("latest", {"keys": keys, "updated": feed.db["updated"]}, {"ttl": CACHE_TTL})


def restore_feed():
    manifest = cache.get("latest")
    if not manifest or manifest["updated"] <= service.feed.db["updated"]:
        return
    parts = [cache.get(key) for key in manifest["keys"]]
    if not all(parts):
        return
    data = json.loads(gzip.decompress(base64.b64decode("".join(parts))))
    for name in ("history", "coaches", "squads", "calendar"):
        save(DATA / (name + ".json"), data[name])
    service.feed = service.Feed()


def refresh_feed():
    global next_refresh
    if (
        not ON_VERCEL
        or time.monotonic() < next_refresh
        or not refresh_lock.acquire(False)
    ):
        return
    try:
        next_refresh = time.monotonic() + 60
        try:
            restore_feed()
        except Exception:
            logging.exception("Could not restore cached feed")
        age = (now() - dt.datetime.fromisoformat(service.feed.db["updated"])).total_seconds()
        if age < 1800:
            next_refresh = time.monotonic() + 1800 - age
            return
        db = calendar()
        service.feed = service.Feed()
        # Bound catch-up work after a period without traffic.
        history(db, limit=32)
        refresh(limit=10)
        service.feed = service.Feed()
        cache_feed(service.feed)
    except Exception:
        logging.exception("Could not refresh football data")
    finally:
        refresh_lock.release()


def initialize():
    global initialized
    if initialized or not ON_VERCEL:
        return
    with refresh_lock:
        if initialized:
            return
        try:
            age = now() - dt.datetime.fromisoformat(service.feed.db["updated"])
            if age.total_seconds() > 1800:
                restore_feed()
        except Exception:
            logging.exception("Falling back to bundled data")
        finally:
            initialized = True


def update_live():
    global next_live
    if time.monotonic() < next_live or not live_lock.acquire(False):
        return
    try:
        next_live = time.monotonic() + 10
        service.tracker.update(service.feed)
    except Exception:
        logging.exception("Could not update live scores")
    finally:
        live_lock.release()


async def app(scope, receive, send):
    if scope["type"] != "http":
        return
    path = scope["path"]
    query = parse_qs(scope.get("query_string", b"").decode("utf-8", "replace"), keep_blank_values=True)
    if path == "/api/pulso":
        path = "/api/" + query.get("resource", [""])[0]
    if scope["method"] not in ("GET", "HEAD"):
        await send({"type": "http.response.start", "status": 405, "headers": []})
        await send({"type": "http.response.body", "body": b""})
        return

    if not initialized:
        await asyncio.to_thread(initialize)
    live = None
    if path in ("/api/fixtures", "/api/predict"):
        live = asyncio.create_task(asyncio.to_thread(update_live))
        # Return the last snapshot if the sports provider is slow.
        await asyncio.wait([live], timeout=5)
    status, headers, body = await asyncio.to_thread(service.api_response, path, query=query)
    if path == "/api/fixtures" and status == 200:
        headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=6"
    await send({
        "type": "http.response.start",
        "status": status,
        "headers": [(key.lower().encode(), value.encode()) for key, value in headers.items()],
    })
    await send({
        "type": "http.response.body",
        "body": body if scope["method"] == "GET" else b"",
    })
    # Finish work within the ASGI invocation after delivering the response.
    if live is not None:
        await live
        await asyncio.to_thread(refresh_feed)
