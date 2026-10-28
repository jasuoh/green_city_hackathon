"""Important places of Heilbronn: quick choices for start and destination, labels on the map.

A curated list in places.json. Coordinates were looked up once in OpenStreetMap via Nominatim
(© OpenStreetMap contributors, ODbL), not guessed. `aliases` are the short names people type
("42 heilbronn", "hbf"), stored the way geocode.normalise writes a query.

Adding or moving a place: every place must lie within 300 m of the walk and the bike network,
or picking it gives a routing error. Check it with the full data: `/api/route` from the place
to the Marktplatz must return 200 for `mode=walk` and `mode=bike`.
"""

import json
from functools import lru_cache
from pathlib import Path

from . import geocode

CATEGORIES = ("transport", "city", "education", "park", "culture", "event")


@lru_cache(maxsize=1)
def load():
    """All places, sorted by category (in CATEGORIES order), then German name; read-only."""
    ps = json.loads((Path(__file__).parent / "places.json").read_text(encoding="utf-8"))
    return tuple(
        sorted(ps, key=lambda p: (CATEGORIES.index(p["category"]), p["name"]["de"]))
    )


def listing(category=None):
    """[{id, name: {de, en}, category, lon, lat}], optionally one category only."""
    return [
        {
            "id": p["id"],
            "name": dict(p["name"]),
            "category": p["category"],
            "lon": p["lon"],
            "lat": p["lat"],
        }
        for p in load()
        if category is None or p["category"] == category
    ]


def find(query, lang="de"):
    """The place a normalised query names, by alias or name, with or without "heilbronn":
    [{label, lon, lat}] in the shape of geocode.search, or []. A bare number is no alias, so a
    house number never jumps to "42"."""
    city = "heilbronn"
    tries = {query, query.removesuffix(f" {city}"), query.removeprefix(f"{city} ")}
    for p in load():
        names = {geocode.normalise(n) for n in p["name"].values()} | set(p["aliases"])
        if tries & names:
            return [{"label": p["name"][lang], "lon": p["lon"], "lat": p["lat"]}]
    return []
