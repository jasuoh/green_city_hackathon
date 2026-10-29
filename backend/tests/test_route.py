from itertools import pairwise

import pytest
from fastapi.testclient import TestClient

from app import routing
from app.main import app
from tests.conftest import WALK_SPEED, lonlat

client = TestClient(app)


def get_route(when="2026-07-15T15:00", **params):
    a, b = lonlat(1), lonlat(2)
    query = {"from": f"{a[0]},{a[1]}", "to": f"{b[0]},{b[1]}", "time": when, **params}
    return client.get("/api/route", params=query)


def count_calls(monkeypatch, module, name):
    """List that grows by one per call of module.name (which still runs)."""
    calls, real = [], getattr(module, name)

    def counted(*args, **kwargs):
        calls.append(1)
        return real(*args, **kwargs)

    monkeypatch.setattr(module, name, counted)
    return calls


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
def test_in_rain_the_cool_route_looks_for_cover_overhead_day_and_night():
    # cover is what is straight above the street (the covered passage), whatever the sun does
    for when in ("2026-07-15T15:00", "2026-07-15T23:30"):
        d = get_route(when, rain="true").json()
        assert d["rain"] is True
        assert round(d["cool_safe"]["length_m"]) == 400
        assert d["cool_safe"]["shade"] > 0.7 and d["fastest"]["shade"] == 0.0
    assert d["sun"]["elevation"] < 0  # the real sun still, for the theme and the card
    # winter's search for sun does not count in the rain
    d = get_route(season="winter", rain="true").json()
    assert round(d["cool_safe"]["length_m"]) == 400
    assert get_route().json()["rain"] is False


@pytest.mark.usefixtures("live_data")
def test_bad_requests():
    assert get_route("not a time").status_code == 422
    r = client.get(
        "/api/route",
        params={"from": "0,0", "to": "9.2,49.1", "time": "2026-07-15T15:00"},
    )
    assert r.status_code == 422 and "network" in r.json()["detail"]


def test_missing_data_is_503(live_data, monkeypatch):
    monkeypatch.setenv("LIVE_DATA_DIR", str(live_data / "nothing"))
    r = get_route()
    assert r.status_code == 503 and "make data" in r.json()["detail"]


@pytest.mark.usefixtures("live_data")
def test_bike_is_the_default_mode():
    assert get_route().json()["mode"] == "bike"


@pytest.mark.usefixtures("live_data")
def test_walk_cool_route_takes_the_shaded_detour_in_both_directions():
    d = get_route(mode="walk").json()
    assert d["mode"] == "walk"
    assert round(d["fastest"]["length_m"]) == 300 and d["fastest"]["shade"] == 0.0
    assert round(d["fastest"]["time_s"]) == round(300 / WALK_SPEED)
    assert round(d["cool_safe"]["length_m"]) == 400 and d["cool_safe"]["shade"] > 0.7
    # B - D is stored as B -> D; the route uses it as D -> B, so its line must be reversed
    coords = [
        f["geometry"]["coordinates"] for f in d["cool_safe"]["geojson"]["features"]
    ]
    assert all(a[-1] == b[0] for a, b in pairwise(coords))
    a, b = lonlat(1), lonlat(2)
    assert coords[0][0] == pytest.approx(list(a)) and coords[-1][-1] == pytest.approx(
        list(b)
    )


@pytest.mark.usefixtures("live_data")
def test_walk_has_no_danger_data():
    d = get_route(mode="walk").json()["cool_safe"]
    assert d["danger"] is None and d["measured_share"] is None
    assert d["geojson"]["features"][0]["properties"]["danger"] is None


@pytest.mark.usefixtures("live_data")
def test_walk_back_uses_the_streets_against_their_direction():
    a, b = lonlat(2), lonlat(1)
    query = {
        "from": f"{a[0]},{a[1]}",
        "to": f"{b[0]},{b[1]}",
        "time": "2026-07-15T15:00",
    }
    d = client.get("/api/route", params={**query, "mode": "walk"}).json()
    assert round(d["cool_safe"]["length_m"]) == 400
    assert client.get("/api/route", params=query).status_code == 404  # bike: one-way


def test_walk_without_walk_data_is_503_and_bike_still_works(live_data):
    for name in ("walk_edges", "walk_points", "walk_lines"):
        (live_data / f"{name}.parquet").unlink()
    r = get_route(mode="walk")
    assert r.status_code == 503 and "make data" in r.json()["detail"]
    assert get_route().status_code == 200


@pytest.mark.usefixtures("live_data")
def test_unknown_mode_is_422():
    assert get_route(mode="car").status_code == 422


@pytest.mark.usefixtures("live_data")
def test_same_route_is_computed_once(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    assert get_route().json() == get_route().json()
    assert calls == [1]


@pytest.mark.usefixtures("live_data")
def test_cache_key_includes_every_parameter(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    get_route()
    get_route(w_heat=2)
    get_route(w_danger=2)
    get_route(w_pm=2)
    get_route(w_rough=2)
    get_route(season="winter")
    get_route(mode="walk")
    get_route("2026-07-15T15:15")
    get_route(rain="true")
    assert len(calls) == 9


@pytest.mark.usefixtures("live_data")
def test_cache_ignores_differences_below_rounding(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    get_route()
    get_route("2026-07-15T15:00:00")  # same minute, written differently
    assert len(calls) == 1


@pytest.mark.usefixtures("live_data")
def test_errors_are_not_cached(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    params = {"from": "0,0", "to": "9.2,49.1", "time": "2026-07-15T15:00"}
    assert client.get("/api/route", params=params).status_code == 422
    assert client.get("/api/route", params=params).status_code == 422
    assert len(calls) == 2
