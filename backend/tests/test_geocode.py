import httpx
from fastapi.testclient import TestClient

from app import geocode
from app.main import app

client = TestClient(app)


def fake_nominatim(monkeypatch, handler):
    calls = []

    def record(request):
        calls.append(request)
        return handler(request)

    monkeypatch.setattr(
        geocode, "client", httpx.Client(transport=httpx.MockTransport(record))
    )
    monkeypatch.setattr(geocode, "MIN_INTERVAL", 0.0)
    geocode.search.cache_clear()
    return calls


def test_search_returns_places_in_heilbronn(monkeypatch):
    hit = {
        "display_name": "Kiliansplatz, Heilbronn",
        "lon": "9.2193",
        "lat": "49.1417",
        "address": {"city": "Heilbronn"},
    }
    calls = fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[hit]))
    r = client.get("/api/geocode", params={"q": "Kiliansplatz"})
    assert r.status_code == 200
    assert r.json() == [
        {"label": "Kiliansplatz, Heilbronn", "lon": 9.2193, "lat": 49.1417}
    ]
    q = calls[0].url.params
    assert q["q"] == "kiliansplatz" and q["bounded"] == "1" and q["viewbox"]
    assert q["addressdetails"] == "1"
    assert "User-Agent" in calls[0].headers
    client.get("/api/geocode", params={"q": "kiliansplatz "})
    assert len(calls) == 1  # cached, same query after normalising


def test_upstream_error_is_502(monkeypatch):
    fake_nominatim(monkeypatch, lambda req: httpx.Response(503))
    assert client.get("/api/geocode", params={"q": "Weipertstraße"}).status_code == 502


def test_empty_query_is_422():
    assert client.get("/api/geocode", params={"q": " "}).status_code == 422


def no_nominatim(monkeypatch):
    return fake_nominatim(monkeypatch, lambda req: httpx.Response(500))


def test_known_place_by_its_short_name_without_nominatim(monkeypatch):
    calls = no_nominatim(monkeypatch)
    r = client.get("/api/geocode", params={"q": "42 Heilbronn"})
    assert r.status_code == 200
    assert r.json() == [
        {"label": "Programmierschule 42", "lon": 9.21547, "lat": 49.15151}
    ]
    assert calls == []


def test_known_place_by_name_and_with_the_city_added(monkeypatch):
    no_nominatim(monkeypatch)
    for q in ("Hbf", "Hauptbahnhof", "Rathaus Heilbronn", "heilbronn hbf"):
        hits = client.get("/api/geocode", params={"q": q}).json()
        assert [h["label"] for h in hits] in (["Hauptbahnhof"], ["Rathaus"]), q


def test_known_place_in_english(monkeypatch):
    no_nominatim(monkeypatch)
    hits = client.get("/api/geocode", params={"q": "42 heilbronn", "lang": "en"}).json()
    assert hits[0]["label"] == "42 Heilbronn coding school"
    hits = client.get("/api/geocode", params={"q": "main station", "lang": "en"}).json()
    assert hits[0]["label"] == "Main station"


def test_a_bare_number_is_not_the_coding_school(monkeypatch):
    calls = fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[]))
    assert client.get("/api/geocode", params={"q": "42"}).json() == []
    assert len(calls) == 1  # asked Nominatim, as for any house number


# Nominatim's answer to "42 Heilbronn" (2026-10-28, trimmed): only the city itself
CITY = {
    "display_name": "Heilbronn, Baden-Württemberg, Deutschland",
    "name": "Heilbronn",
    "addresstype": "city",
    "address": {"city": "Heilbronn"},
    "lon": "9.218655",
    "lat": "49.142291",
}


def test_the_bare_city_is_no_hit_for_a_longer_query(monkeypatch):
    fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[CITY]))
    assert (
        client.get("/api/geocode", params={"q": "Gibtsnicht 7 Heilbronn"}).json() == []
    )


def test_the_city_is_a_hit_when_asked_for(monkeypatch):
    fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[CITY]))
    hits = client.get("/api/geocode", params={"q": "Heilbronn"}).json()
    assert [h["label"] for h in hits] == [CITY["display_name"]]


# Nominatim's answer to "bahnhofstraße 10" (2026-10-29, trimmed): the view box reaches Weinsberg
WEINSBERG = {
    "display_name": "10, Bahnhofstraße, Weinsberg (Kernstadt), Weinsberg, Landkreis Heilbronn",
    "addresstype": "building",
    "address": {"town": "Weinsberg (Kernstadt)", "county": "Landkreis Heilbronn"},
    "lon": "9.2882183",
    "lat": "49.1510621",
}
# and to "frankenbacher straße 10, heilbronn": an outer district is in the city too
NECKARGARTACH = {
    "display_name": "10, Frankenbacher Straße, Neckargartach, Heilbronn, Baden-Württemberg",
    "addresstype": "building",
    "address": {"suburb": "Neckargartach", "city": "Heilbronn"},
    "lon": "9.2019297",
    "lat": "49.1689939",
}


def test_hits_outside_the_city_are_dropped(monkeypatch):
    fake_nominatim(
        monkeypatch, lambda req: httpx.Response(200, json=[WEINSBERG, NECKARGARTACH])
    )
    hits = client.get("/api/geocode", params={"q": "Bahnhofstraße 10"}).json()
    assert [h["label"] for h in hits] == [NECKARGARTACH["display_name"]]


def test_a_long_query_is_422_without_nominatim(monkeypatch):
    calls = no_nominatim(monkeypatch)
    r = client.get("/api/geocode", params={"q": "a" * 201})
    assert r.status_code == 422
    assert calls == []
    assert (
        client.get("/api/geocode", params={"q": "Hbf" + " " * 300}).status_code == 200
    )


def test_a_query_of_200_characters_is_searched(monkeypatch):
    calls = fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[]))
    assert client.get("/api/geocode", params={"q": "a" * 200}).status_code == 200
    assert len(calls) == 1
