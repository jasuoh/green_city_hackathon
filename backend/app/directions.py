"""Turn-by-turn instructions (German) for our own route via Valhalla `trace_route`.

Valhalla snaps the route shape to its map and describes it. We use the public FOSSGIS server
(https://valhalla1.openstreetmap.de), which is meant for demos and fair use: answers are cached
per route shape and mode, and a slow server fails after TIMEOUT. The route itself never
depends on Valhalla; the frontend hides the instructions when this fails.
"""

import math
import os
from functools import lru_cache
from itertools import pairwise

import httpx

from .geocode import USER_AGENT

VALHALLA = os.environ.get("VALHALLA_URL", "https://valhalla1.openstreetmap.de")
URL = f"{VALHALLA}/trace_route"
SOURCE = "Valhalla (FOSSGIS server), © OpenStreetMap contributors"
TIMEOUT = 5.0  # s
STEP_M = 15.0  # map matching needs dense points, also on long straight edges
MAX_POINTS = 2000
COSTING = {"bike": "bicycle", "walk": "pedestrian"}

client = httpx.Client(timeout=TIMEOUT, headers={"User-Agent": USER_AGENT})


class DirectionsError(RuntimeError):
    pass


def _metres(a, b):
    """Distance between two lon/lat points; equirectangular, fine for a city."""
    kx = 111320 * math.cos(math.radians(a[1]))
    return math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * 110540)


def densify(coords, step_m=STEP_M, max_points=MAX_POINTS):
    """Points along the line at most step_m apart, thinned evenly to at most max_points."""
    out = [coords[0]]
    for a, b in pairwise(coords):
        n = max(1, math.ceil(_metres(a, b) / step_m))
        out += [
            (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
            for k in range(1, n + 1)
        ]
    out[-1] = coords[-1]
    k = math.ceil(len(out) / max_points)
    if k > 1:
        out = out[:-1:k] + [out[-1]]
    return out


def instructions(coords, mode="bike"):
    """[{instruction, length_m}] for the route coords [(lon, lat), …]; raises DirectionsError."""
    key = tuple((round(lon, 6), round(lat, 6)) for lon, lat in coords)
    return trace(key, mode)


@lru_cache(maxsize=256)
def trace(shape, mode):
    body = {
        "shape": [{"lon": lon, "lat": lat} for lon, lat in densify(shape)],
        "costing": COSTING[mode],
        "shape_match": "map_snap",
        "directions_options": {"language": "de-DE", "units": "kilometers"},
    }
    try:
        r = client.post(URL, json=body)
        answer = r.json()
    except (httpx.HTTPError, ValueError) as ex:
        raise DirectionsError(f"Valhalla not reachable: {ex}") from ex
    trip = answer.get("trip") if isinstance(answer, dict) else None
    if not trip:
        reason = answer.get("error") if isinstance(answer, dict) else None
        raise DirectionsError(f"Valhalla found no route: {reason or r.status_code}")
    return [
        {"instruction": m["instruction"], "length_m": round(m["length"] * 1000)}
        for leg in trip["legs"]
        for m in leg["maneuvers"]
    ]
