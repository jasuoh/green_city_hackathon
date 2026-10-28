"""Hourly weather for one day in Heilbronn via Bright Sky (Deutscher Wetterdienst data).

Bright Sky (https://brightsky.dev) serves DWD open data without a key: past hours are
observations of the Heilbronn/Neckar station, later hours the DWD MOSMIX forecast. One point
(the Marktplatz) stands for the whole city. A day is cached for TTL; at most CACHE_SIZE days are
kept. Bright Sky down or slow fails after TIMEOUT per network step; the routes never depend on it.
Attribution: "Datenbasis: Deutscher Wetterdienst" (CC BY 4.0).
"""

import os
import threading
import time
from collections import OrderedDict

import httpx

from .geocode import USER_AGENT

BRIGHT_SKY = os.environ.get("BRIGHT_SKY_URL", "https://api.brightsky.dev")
URL = f"{BRIGHT_SKY}/weather"
LAT, LON = 49.1417, 9.2193  # Marktplatz
SOURCE = "Bright Sky (brightsky.dev)"
ATTRIBUTION = "Wetterdaten: Deutscher Wetterdienst (via Bright Sky)"
TIMEOUT = 5.0  # s per connect, write and read
MIN_INTERVAL = 0.2  # s between requests
TTL = 1800.0  # s a day stays cached
CACHE_SIZE = 64  # days
OBSERVED = {"historical", "current"}  # Bright Sky source types that are measurements

client = httpx.Client(timeout=TIMEOUT, headers={"User-Agent": USER_AGENT})
_lock = threading.Lock()  # cache
_throttle_lock = threading.Lock()
_last = 0.0
_cache = OrderedDict()  # date -> (expires, day)


class WeatherError(RuntimeError):
    """Bright Sky unreachable or its answer unusable."""


class NoWeather(WeatherError):
    """Bright Sky has no data for the date."""


def _now():
    return time.monotonic()


def clear_cache():
    with _lock:
        _cache.clear()


def day(date):
    """Weather for every hour of `date` (YYYY-MM-DD, Europe/Berlin); raises WeatherError."""
    with _lock:
        hit = _cache.get(date)
        if hit and hit[0] > _now():
            _cache.move_to_end(date)
            return hit[1]
    result = _fetch(date)
    with _lock:
        _cache[date] = (_now() + TTL, result)
        _cache.move_to_end(date)
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return result


def _throttle():
    global _last
    with _throttle_lock:
        wait = _last + MIN_INTERVAL - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last = time.monotonic()


def _fetch(date):
    params = {"lat": LAT, "lon": LON, "date": date, "tz": "Europe/Berlin"}
    _throttle()
    try:
        r = client.get(URL, params=params)
        if r.status_code == 404:
            raise NoWeather(f"no weather data for {date}")
        r.raise_for_status()
        answer = r.json()
        types = {s["id"]: s["observation_type"] for s in answer["sources"]}
        hours = [
            {
                "time": w["timestamp"][11:16],
                # unambiguous on the night the clocks go back, when "02:00" appears twice
                "timestamp": w["timestamp"],
                "temperature_c": w["temperature"],
                "cloud_cover": w["cloud_cover"],
                "precipitation_mm": w["precipitation"],
                "precipitation_probability": w["precipitation_probability"],
                "sunshine_min": w["sunshine"],
                "wind_speed_kmh": w["wind_speed"],
                "wind_direction": w["wind_direction"],
                "condition": w["condition"],
                "icon": w["icon"],
                "observed": types.get(w["source_id"]) in OBSERVED,
            }
            for w in answer["weather"]
            if w["timestamp"][:10] == date  # Bright Sky adds the next midnight
        ]
    except NoWeather:
        raise
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as ex:
        raise WeatherError(f"weather not available: {ex!r}") from ex
    if not hours:
        raise NoWeather(f"no weather data for {date}")
    return {"date": date, "source": SOURCE, "attribution": ATTRIBUTION, "hours": hours}
