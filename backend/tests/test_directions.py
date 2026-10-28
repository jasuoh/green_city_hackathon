import json
from itertools import pairwise
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import directions
from app.main import app

client = TestClient(app)
# Valhalla trace_route for Hauptbahnhof -> Pfühlpark by bike, recorded on 2026-10-28 and trimmed.
RECORDED = json.loads(
    (Path(__file__).parent / "data" / "valhalla_trace_route.json").read_text(
        encoding="utf-8"
    )
)
ROUTE = [[9.2073, 49.1425], [9.2080, 49.1418], [9.2100, 49.1420]]


class FakeValhalla(list):
    """The requests Valhalla received; `answer` sets how it replies (recorded trip by default)."""

    def __init__(self):
        super().__init__()
        self.answer = lambda request: httpx.Response(200, json=RECORDED)

    def __call__(self, request):
        self.append(request)
        return self.answer(request)


@pytest.fixture
def valhalla(monkeypatch):
    fake = FakeValhalla()
    monkeypatch.setattr(
        directions, "client", httpx.Client(transport=httpx.MockTransport(fake))
    )
    monkeypatch.setattr(directions, "MIN_INTERVAL", 0.0)
    directions.clear_cache()
    yield fake
    directions.clear_cache()


def post(coords=ROUTE, **body):
    return client.post("/api/directions", json={"coords": coords, **body})


def test_returns_german_instructions_for_the_route(valhalla):
    r = post()
    assert r.status_code == 200
    d = r.json()
    first = d["maneuvers"][0]
    assert first == {
        "instruction": "Auf Hauptbahnhof Richtung Südosten radeln.",
        "length_m": 33,
    }
    assert d["maneuvers"][-1]["instruction"] == "Ziel erreicht."
    assert "Valhalla" in d["source"]
    sent = json.loads(valhalla[0].content)
    assert sent["costing"] == "bicycle" and sent["shape_match"] == "map_snap"
    assert sent["directions_options"]["language"] == "de-DE"
    assert sent["shape"][0] == {"lon": 9.2073, "lat": 49.1425}
    assert sent["shape"][-1] == {"lon": 9.21, "lat": 49.142}
    assert "User-Agent" in valhalla[0].headers


def test_same_route_is_asked_only_once(valhalla):
    assert post().status_code == 200
    assert post().status_code == 200
    assert len(valhalla) == 1


def test_cache_ignores_differences_below_rounding(valhalla):
    post()
    post([[9.20730004, 49.1425], *ROUTE[1:]])
    assert len(valhalla) == 1


def test_cache_forgets_the_oldest_route(valhalla, monkeypatch):
    monkeypatch.setattr(directions, "CACHE_SIZE", 2)
    for lon in (9.2101, 9.2102, 9.2103, 9.2101):
        post([*ROUTE[:2], [lon, 49.142]])
    assert len(valhalla) == 4  # 9.2101 was evicted by the third route


def test_walk_mode_uses_the_pedestrian_profile(valhalla):
    assert post(mode="walk").status_code == 200
    assert json.loads(valhalla[0].content)["costing"] == "pedestrian"
    post(mode="bike")
    assert len(valhalla) == 2  # cached per mode


def test_english_instructions_ask_valhalla_in_english(valhalla):
    assert post(language="en").status_code == 200
    assert json.loads(valhalla[0].content)["directions_options"]["language"] == "en-US"


def test_language_is_part_of_the_cache_key(valhalla):
    post(language="de")
    post(language="en")
    assert len(valhalla) == 2


def test_unknown_language_is_422(valhalla):
    assert post(language="fr").status_code == 422 and valhalla == []


def test_slow_valhalla_is_502_and_not_cached(valhalla):
    def timeout(request):
        raise httpx.ReadTimeout("timed out", request=request)

    valhalla.answer = timeout
    r = post()
    assert r.status_code == 502 and "Valhalla" in r.json()["detail"]
    valhalla.answer = lambda req: httpx.Response(200, json=RECORDED)
    assert post().status_code == 200
    assert len(valhalla) == 2


def test_valhalla_error_answer_is_502(valhalla):
    valhalla.answer = lambda req: httpx.Response(
        400, json={"error_code": 443, "error": "no route match", "status_code": 400}
    )
    r = post()
    assert r.status_code == 502 and "no route match" in r.json()["detail"]


def test_valhalla_trip_without_maneuvers_is_502(valhalla):
    valhalla.answer = lambda req: httpx.Response(200, json={"trip": {"legs": [{}]}})
    assert post().status_code == 502


def test_valhalla_html_error_page_is_502(valhalla):
    valhalla.answer = lambda req: httpx.Response(503, text="<html>busy</html>")
    assert post().status_code == 502


@pytest.mark.parametrize(
    "body",
    [
        {"coords": [[9.2073, 49.1425]]},
        {"coords": ROUTE, "mode": "car"},
        {"coords": [[9.2073]] * 3},
        {"coords": [[200.0, 49.1]] * 2},
        {"coords": [[-180.0, 0.0], [180.0, 0.0]]},  # outside Heilbronn
        {"coords": [[9.2073, 49.1425], [9.2073, 49.30]]},
        {"coords": [[9.2073, 49.1425]] * 5001},
    ],
)
def test_bad_request_is_422(valhalla, body):
    assert client.post("/api/directions", json=body).status_code == 422
    assert valhalla == []


def test_nan_coordinate_is_422(valhalla):
    body = '{"coords": [[NaN, 49.14], [9.2, 49.14]]}'
    r = client.post(
        "/api/directions", content=body, headers={"Content-Type": "application/json"}
    )
    assert r.status_code == 422 and valhalla == []


def test_real_client_times_out_after_timeout():
    assert directions.client.timeout.read == directions.TIMEOUT


def test_densify_keeps_the_ends_and_closes_gaps():
    a, b = (9.2073, 49.1425), (9.2073, 49.1434)  # ~100 m north
    pts = directions.densify([a, b], step_m=15)
    assert pts[0] == a and pts[-1] == b
    assert max(directions._metres(p, q) for p, q in pairwise(pts)) <= 15
    assert len(pts) == 8


def test_densify_caps_the_number_of_points():
    a, b = (9.10, 49.10), (9.30, 49.20)  # ~18 km
    pts = directions.densify([a, b], step_m=15, max_points=100)
    assert len(pts) <= 100 and pts[0] == a and pts[-1] == b


def test_densify_work_is_bounded_for_many_long_segments():
    zigzag = [(9.10, 49.10), (9.30, 49.20)] * 500  # 999 segments of ~18 km
    pts = directions.densify(zigzag, step_m=15, max_points=2000)
    assert len(pts) <= 2000 and pts[-1] == zigzag[-1]


def test_densify_thinning_never_exceeds_max_points():
    line = [(9.20 + i * 0.0001, 49.14) for i in range(4000)]  # 3999 short segments
    pts = directions.densify(line, step_m=15, max_points=2000)
    assert len(pts) <= 2000 and pts[0] == line[0] and pts[-1] == line[-1]
