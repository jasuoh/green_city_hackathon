"""Address search via Nominatim (OpenStreetMap), limited to the Heilbronn area.

Usage policy (https://operations.osmfoundation.org/policies/nominatim/): at most one request per
second, an identifying User-Agent, results cached, no search-as-you-type. The frontend searches
only when the user submits the field.
"""

import threading
import time
from functools import lru_cache

import httpx

URL = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "CoolSafeRoutesHeilbronn/0.1 (Green City Hackathon Heilbronn 2026)"
VIEWBOX = "9.08,49.23,9.33,49.06"  # Stadtkreis Heilbronn: left, top, right, bottom
CITY = (
    "Heilbronn"  # the box also covers Weinsberg and others; only hits in the city count
)
MAX_QUERY = 200  # characters; a longer query is no address
MIN_INTERVAL = 1.0  # s between requests

client = httpx.Client(timeout=5.0, headers={"User-Agent": USER_AGENT})
_lock = threading.Lock()
_last = 0.0


class GeocodeError(RuntimeError):
    pass


def _throttle():
    global _last
    with _lock:
        wait = _last + MIN_INTERVAL - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last = time.monotonic()


@lru_cache(maxsize=1024)
def search(q):
    """Up to five places for the normalised query q: [{label, lon, lat}]."""
    _throttle()
    params = {
        "q": q,
        "format": "jsonv2",
        "limit": 5,
        "countrycodes": "de",
        "viewbox": VIEWBOX,
        "bounded": 1,
        "addressdetails": 1,
        "accept-language": "de",
    }
    try:
        r = client.get(URL, params=params)
        r.raise_for_status()
        hits = r.json()
    except (httpx.HTTPError, ValueError) as ex:
        raise GeocodeError(f"address search failed: {ex}") from ex
    return [
        {"label": h["display_name"], "lon": float(h["lon"]), "lat": float(h["lat"])}
        for h in hits
        if h.get("address", {}).get("city") == CITY and not _bare_city(h, q)
    ]


# Nominatim reads "42 heilbronn" as house number + city and answers with the city itself;
# shown as a hit, that puts a marker in the city centre (#19).
CITY_TYPES = {"city", "town", "village", "municipality", "county", "state"}


def _bare_city(hit, q):
    """True for a whole town or region, unless the query was just its name."""
    return hit.get("addresstype") in CITY_TYPES and normalise(hit.get("name", "")) != q


def normalise(q):
    return " ".join(q.split()).lower()
