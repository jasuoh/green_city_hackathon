import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import lonlat

client = TestClient(app)


def get_route(when="2026-07-15T15:00", **params):
    a, b = lonlat(1), lonlat(2)
    query = {"from": f"{a[0]},{a[1]}", "to": f"{b[0]},{b[1]}", "time": when, **params}
    return client.get("/api/route", params=query)


@pytest.mark.usefixtures("live_data")
def test_summer_cool_route_takes_the_shaded_detour():
    r = get_route()
    assert r.status_code == 200
    d = r.json()
    assert round(d["fastest"]["length_m"]) == 300 and d["fastest"]["shade"] == 0.0
    assert round(d["cool_safe"]["length_m"]) == 400 and d["cool_safe"]["shade"] > 0.7
    assert d["sun"]["elevation"] > 40
    feats = d["cool_safe"]["geojson"]["features"]
    assert len(feats) == 3 and {"shade", "danger"} <= feats[0]["properties"].keys()
    assert feats[0]["geometry"]["type"] == "LineString"


@pytest.mark.usefixtures("live_data")
def test_winter_looks_for_sun():
    d = get_route(season="winter").json()
    assert round(d["cool_safe"]["length_m"]) == 300


@pytest.mark.usefixtures("live_data")
def test_night_everything_is_shade():
    d = get_route("2026-07-15T23:30").json()
    assert d["sun"]["elevation"] < 0
    assert d["fastest"]["shade"] == 1.0 and round(d["cool_safe"]["length_m"]) == 300


@pytest.mark.usefixtures("live_data")
def test_bad_requests():
    assert get_route("not a time").status_code == 422
    r = client.get(
        "/api/route",
        params={"from": "0,0", "to": "9.2,49.1", "time": "2026-07-15T15:00"},
    )
    assert r.status_code == 422 and "network" in r.json()["detail"]


def test_missing_data_is_503(tmp_path, monkeypatch):
    from app import shade

    monkeypatch.setenv("LIVE_DATA_DIR", str(tmp_path / "nothing"))
    shade.get_data.cache_clear()
    r = get_route()
    shade.get_data.cache_clear()
    assert r.status_code == 503 and "make data" in r.json()["detail"]
