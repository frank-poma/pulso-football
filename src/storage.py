"""Read bundled seed data and keep refreshes in a separate writable directory."""

import json
import os
import tempfile
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
BUNDLED = BASE / "data" / "processed"
ON_VERCEL = os.environ.get("VERCEL") == "1"
DATA = Path(tempfile.mkdtemp(prefix="pulso-")) if ON_VERCEL else BASE / "data"
LOGOS = BASE / "public" / "logos"


def save(file, obj):
    tmp = file.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    tmp.replace(file)


def read(file, default):
    if file.parent == DATA and not file.exists():
        file = BUNDLED / file.name
    return json.loads(file.read_text(encoding="utf-8")) if file.exists() else default
