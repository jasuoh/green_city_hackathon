import pytest
from fastapi.testclient import TestClient

from app import geocode, places
from app.main import app
from tests.test_sample_data import no_full_data  # noqa: F401 (fixture)

client = TestClient(app)
W, N, E, S = (float(v) for v in geocode.VIEWBOX.split(","))


def test_places_have_both_languages_and_lie_in_heilbronn():
    ps = client.get("/api/places").json()
    ids = {p["id"] for p in ps}
    assert {
        "hbf",
        "rathaus",
        "hochschule-sontheim",
        "programmierschule-42",
        "pfuehlpark",
    } <= ids
    for p in ps:
        assert set(p) == {"id", "name", "category", "lon", "lat"}  # no aliases
        assert set(p["name"]) == {"de", "en"}
        assert p["name"]["de"] and p["name"]["en"]
        assert p["category"] in places.CATEGORIES
        assert W <= p["lon"] <= E and S <= p["lat"] <= N


def test_sorted_by_category_then_name():
    ps = client.get("/api/places").json()
    keys = [(places.CATEGORIES.index(p["category"]), p["name"]["de"]) for p in ps]
    assert keys == sorted(keys)


def test_category_filter():
    ps = client.get("/api/places", params={"category": "park"}).json()
    assert ps and {p["category"] for p in ps} == {"park"}
    assert len(ps) == sum(p["category"] == "park" for p in places.load())


def test_unknown_category_is_422():
    assert client.get("/api/places", params={"category": "zoo"}).status_code == 422


def test_ids_and_aliases_are_unique():
    ps = places.load()
    ids = [p["id"] for p in ps]
    aliases = [a for p in ps for a in p["aliases"]]
    assert len(ids) == len(set(ids))
    assert len(aliases) == len(set(aliases))
    # aliases are stored the way geocode.normalise writes a query
    assert all(a == geocode.normalise(a) for a in aliases)


def test_short_names_for_issue_19():
    by_alias = {a: p["id"] for p in places.load() for a in p["aliases"]}
    assert by_alias["42 heilbronn"] == "programmierschule-42"
    assert by_alias["hbf"] == "hbf"


def test_responses_cannot_change_the_cached_list():
    places.listing()[0]["name"]["de"] = "changed"
    assert places.listing()[0]["name"]["de"] != "changed"
    assert isinstance(places.load(), tuple)


# The committed sample covers about 600 m around the Marktplatz; places outside it are checked
# against the full data before a place is added (rule in places.py).
@pytest.mark.usefixtures("no_full_data")
@pytest.mark.parametrize(
    "place", ["marktplatz", "rathaus", "harmonie", "kilianskirche"]
)
@pytest.mark.parametrize("mode", ["walk", "bike"])
def test_places_in_the_sample_are_on_the_network(place, mode):
    p = next(p for p in places.load() if p["id"] == place)
    to = "9.21938,49.14171" if place == "marktplatz" else "9.21866,49.14232"
    r = client.get(
        "/api/route",
        params={
            "from": f"{p['lon']},{p['lat']}",
            "to": to,
            "time": "2026-07-15T15:00",
            "mode": mode,
        },
    )
    assert r.status_code == 200
