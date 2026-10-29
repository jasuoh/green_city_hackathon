"""Rain radar for Heilbronn via Bright Sky (DWD RADOLAN), for "rain on the route" (#82).

Bright Sky's /radar (https://brightsky.dev/docs/#/operations/getRadar) gives precipitation on a
1 km grid every 5 minutes, about one hour back and the nowcast up to two hours ahead, without a
key. We ask once per TTL for a square around the Marktplatz and pass the frames on in mm/h with
the grid's corners in lon/lat, in the order a MapLibre image source wants them. Attribution:
"Datenbasis: Deutscher Wetterdienst" (CC BY 4.0).

It did not rain on the days we built this, so `demo_frames` draws a made-up rain front that
crosses the city; the app labels it as a demo.
"""

import math
import threading
import time
from datetime import UTC, datetime, timedelta

import httpx

from .geocode import USER_AGENT
from .weather import ATTRIBUTION, BRIGHT_SKY, LAT, LON

URL = f"{BRIGHT_SKY}/radar"
DISTANCE = 12_000  # m from the Marktplatz to the edge of the square: the whole city
TIMEOUT = 5.0  # s per connect, write and read
TTL = 300.0  # s: Bright Sky gets a new frame every 5 minutes
TO_MM_H = 0.01 * 12  # 0.01 mm per 5 minutes -> mm per hour

client = httpx.Client(timeout=TIMEOUT, headers={"User-Agent": USER_AGENT})
_lock = threading.Lock()
_cache = {}  # "live" -> (expires, answer)


class RadarError(RuntimeError):
    """Bright Sky unreachable or its answer unusable."""


def _now():
    return time.monotonic()


def clear_cache():
    with _lock:
        _cache.clear()


def frames():
    """The current radar frames: {frames: [{time, mm_h}], corners, rows, cols, attribution, demo}."""
    with _lock:
        hit = _cache.get("live")
        if hit and hit[0] > _now():
            return hit[1]
    answer = _fetch()
    with _lock:
        _cache["live"] = (_now() + TTL, answer)
    return answer


def _fetch():
    # from now on (Bright Sky's default starts an hour back): the nowcast for the next two hours
    params = {
        "lat": LAT,
        "lon": LON,
        "distance": DISTANCE,
        "format": "plain",
        "date": _five_minutes(datetime.now(UTC)).strftime("%Y-%m-%dT%H:%M+00:00"),
    }
    try:
        r = client.get(URL, params=params)
        r.raise_for_status()
        data = r.json()
        raw = data["radar"]
        # Bright Sky: top left, bottom left, bottom right, top right (lon, lat)
        tl, bl, br, tr = data["geometry"]["coordinates"]
        out = [
            {
                "time": f["timestamp"],
                "mm_h": [
                    [round(v * TO_MM_H, 1) for v in row] for row in f["precipitation_5"]
                ],
            }
            for f in raw
        ]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as ex:
        raise RadarError(f"rain radar failed: {ex}") from ex
    if not out:
        raise RadarError("rain radar sent no frames")
    return _answer(out, [tl, tr, br, bl], demo=False)


def _five_minutes(t):
    """`t` rounded down to the 5-minute step of the radar frames."""
    return t.replace(second=0, microsecond=0) - timedelta(minutes=t.minute % 5)


def _answer(out, corners, demo):
    return {
        "frames": out,
        "corners": [[float(x), float(y)] for x, y in corners],
        "rows": len(out[0]["mm_h"]),
        "cols": len(out[0]["mm_h"][0]),
        "attribution": ATTRIBUTION,
        "demo": demo,
    }


# The square Bright Sky answers for the Marktplatz (recorded 2026-10-29), for the demo frames
DEMO_CORNERS = [
    [9.05945, 49.2461],
    [9.38287, 49.24897],
    [9.38633, 49.03737],
    [9.06473, 49.03452],
]
DEMO_SIZE = 25
DEMO_FRAMES = 25  # now and the next two hours


def demo_frames(now=None):
    """A made-up rain front from the west: it reaches the centre in about an hour, peak 9 mm/h."""
    start = _five_minutes(now or datetime.now(UTC))
    out = []
    for i in range(DEMO_FRAMES):
        cx = -4 + i * (DEMO_SIZE + 8) / (DEMO_FRAMES - 1)  # centre column, west to east
        cy = 11 + 2 * math.sin(i / 6)
        grid = [
            [
                round(9 * math.exp(-(((c - cx) / 3.5) ** 2) - ((r - cy) / 7) ** 2), 1)
                for c in range(DEMO_SIZE)
            ]
            for r in range(DEMO_SIZE)
        ]
        grid = [[v if v >= 0.2 else 0 for v in row] for row in grid]
        out.append(
            {"time": (start + timedelta(minutes=5 * i)).isoformat(), "mm_h": grid}
        )
    return _answer(out, DEMO_CORNERS, demo=True)
