"""Important places of Heilbronn: quick choices for start and destination, labels on the map.

A curated list in places.json. Coordinates were looked up once in OpenStreetMap via Nominatim
(© OpenStreetMap contributors, ODbL), not guessed. `aliases` are the short names people type
("42 heilbronn", "hbf"), stored the way geocode.normalise writes a query.
"""

import json
from functools import lru_cache
from pathlib import Path

CATEGORIES = ("transport", "city", "education", "park", "culture", "event")


@lru_cache(maxsize=1)
def load():
    """All places, sorted by category (in CATEGORIES order), then German name."""
    ps = json.loads((Path(__file__).parent / "places.json").read_text(encoding="utf-8"))
    return sorted(ps, key=lambda p: (CATEGORIES.index(p["category"]), p["name"]["de"]))


def listing(category=None):
    """[{id, name: {de, en}, category, lon, lat}], optionally one category only."""
    return [
        {k: p[k] for k in ("id", "name", "category", "lon", "lat")}
        for p in load()
        if category is None or p["category"] == category
    ]
