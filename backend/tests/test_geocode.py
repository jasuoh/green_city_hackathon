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
    hit = {"display_name": "Kiliansplatz, Heilbronn", "lon": "9.2193", "lat": "49.1417"}
    calls = fake_nominatim(monkeypatch, lambda req: httpx.Response(200, json=[hit]))
    r = client.get("/api/geocode", params={"q": "Kiliansplatz"})
    assert r.status_code == 200
    assert r.json() == [
        {"label": "Kiliansplatz, Heilbronn", "lon": 9.2193, "lat": 49.1417}
    ]
    q = calls[0].url.params
    assert q["q"] == "kiliansplatz" and q["bounded"] == "1" and q["viewbox"]
    assert "User-Agent" in calls[0].headers
    client.get("/api/geocode", params={"q": "kiliansplatz "})
    assert len(calls) == 1  # cached, same query after normalising


def test_upstream_error_is_502(monkeypatch):
    fake_nominatim(monkeypatch, lambda req: httpx.Response(503))
    assert client.get("/api/geocode", params={"q": "Bahnhof"}).status_code == 502


def test_empty_query_is_422():
    assert client.get("/api/geocode", params={"q": " "}).status_code == 422
