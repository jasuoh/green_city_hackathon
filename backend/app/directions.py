"""Turn-by-turn instructions (German or English) for our own route via Valhalla `trace_route`.

Valhalla snaps the route shape to its map and describes it. We use the public FOSSGIS server
(https://valhalla1.openstreetmap.de), which is meant for demos and fair use: answers are cached
per route shape, mode and language, requests are spaced at least MIN_INTERVAL apart, and a slow server
fails after TIMEOUT per network step. The route itself never depends on Valhalla; the frontend
hides the instructions when this fails.
"""

import hashlib
import math
import os
import threading
import time
from collections import OrderedDict
from itertools import pairwise

import httpx

from .geocode import USER_AGENT

VALHALLA = os.environ.get("VALHALLA_URL", "https://valhalla1.openstreetmap.de")
URL = f"{VALHALLA}/trace_route"
SOURCE = "Valhalla (FOSSGIS server), © OpenStreetMap contributors"
TIMEOUT = 5.0  # s per connect, write and read
MIN_INTERVAL = 0.2  # s between requests
STEP_M = 15.0  # map matching needs dense points, also on long straight edges
MAX_POINTS = 2000
CACHE_SIZE = 256
COSTING = {"bike": "bicycle", "walk": "pedestrian"}
LANGUAGES = {"de": "de-DE", "en": "en-US"}

client = httpx.Client(timeout=TIMEOUT, headers={"User-Agent": USER_AGENT})
_lock = threading.Lock()  # cache
_throttle_lock = threading.Lock()
_last = 0.0
_cache = OrderedDict()  # (sha256 of the rounded shape, mode, language) -> maneuvers


class DirectionsError(RuntimeError):
    pass


def _metres(a, b):
    """Distance between two lon/lat points; equirectangular, fine for a city."""
    kx = 111320 * math.cos(math.radians(a[1]))
    return math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * 110540)


def densify(coords, step_m=STEP_M, max_points=MAX_POINTS):
    """Points along the line about step_m apart, at most max_points.

    The step grows with the route length, so the work stays bounded for any input.
    """
    step = max(step_m, sum(_metres(a, b) for a, b in pairwise(coords)) / max_points)
    out = [coords[0]]
    for a, b in pairwise(coords):
        n = max(1, math.ceil(_metres(a, b) / step))
        out += [
            (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
            for k in range(1, n + 1)
        ]
    out[-1] = coords[-1]
    # thin to every k-th point; the last point is added back without exceeding max_points
    k = math.ceil((len(out) - 1) / (max_points - 1))
    if k > 1:
        out = out[:-1:k] + [out[-1]]
    return out


def clear_cache():
    with _lock:
        _cache.clear()


def instructions(coords, mode="bike", language="de"):
    """[{instruction, length_m}] for the route coords [(lon, lat), …]; raises DirectionsError."""
    shape = tuple((round(lon, 6), round(lat, 6)) for lon, lat in coords)
    key = (hashlib.sha256(repr(shape).encode()).hexdigest(), mode, language)
    with _lock:
        if key in _cache:
            _cache.move_to_end(key)
            return _cache[key]
    maneuvers = trace(shape, mode, language)
    with _lock:
        _cache[key] = maneuvers
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return maneuvers


def _throttle():
    global _last
    with _throttle_lock:
        wait = _last + MIN_INTERVAL - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last = time.monotonic()


def trace(shape, mode, language="de"):
    """Ask Valhalla (uncached)."""
    body = {
        "shape": [{"lon": lon, "lat": lat} for lon, lat in densify(shape)],
        "costing": COSTING[mode],
        "shape_match": "map_snap",
        "directions_options": {"language": LANGUAGES[language], "units": "kilometers"},
    }
    _throttle()
    try:
        r = client.post(URL, json=body)
        answer = r.json()
    except (httpx.HTTPError, ValueError) as ex:
        raise DirectionsError(f"Valhalla not reachable: {ex}") from ex
    trip = answer.get("trip") if isinstance(answer, dict) else None
    if not trip:
        reason = answer.get("error") if isinstance(answer, dict) else None
        raise DirectionsError(f"Valhalla found no route: {reason or r.status_code}")
    try:
        return [
            {"instruction": m["instruction"], "length_m": round(m["length"] * 1000)}
            for leg in trip["legs"]
            for m in leg["maneuvers"]
        ]
    except (KeyError, TypeError) as ex:
        raise DirectionsError(f"unexpected Valhalla answer: {ex!r}") from ex
