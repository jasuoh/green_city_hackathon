from fastapi.testclient import TestClient

from app import geocode, places
from app.main import app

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
