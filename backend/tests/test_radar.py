import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import radar
from app.main import app

client = TestClient(app)

# Bright Sky /radar (format=plain) around the Marktplatz on 2026-10-29, trimmed to 3 frames; it did
# not rain that morning, so a small rain cell was written into frames 2 and 3 (80 and 150 = 0.8 and
# 1.5 mm per 5 minutes).
RECORDED = json.loads(
    (Path(__file__).parent / "data" / "radar_brightsky.json").read_text()
)


class FakeBrightSky:
    """The requests Bright Sky received; `answer` sets how it replies (recorded frames by default)."""

    def __init__(self):
        self.requests = []
        self.answer = lambda request: httpx.Response(200, json=RECORDED)

    def __call__(self, request):
        self.requests.append(request)
        return self.answer(request)


@pytest.fixture
def brightsky(monkeypatch):
    fake = FakeBrightSky()
    monkeypatch.setattr(
        radar, "client", httpx.Client(transport=httpx.MockTransport(fake))
    )
    radar.clear_cache()
    yield fake
    radar.clear_cache()


def test_frames_in_mm_per_hour_with_the_corners_in_map_order(brightsky):
    r = client.get("/api/radar")
    assert r.status_code == 200
    body = r.json()
    assert body["demo"] is False
    assert body["attribution"] == "Datenbasis: Deutscher Wetterdienst (via Bright Sky)"
    # MapLibre image source order: top left, top right, bottom right, bottom left (lon, lat)
    assert body["corners"] == [
        [9.05945, 49.2461],
        [9.38287, 49.24897],
        [9.38633, 49.03737],
        [9.06473, 49.03452],
    ]
    assert [f["time"] for f in body["frames"]] == [
        "2026-10-29T07:45:00+00:00",
        "2026-10-29T07:50:00+00:00",
        "2026-10-29T07:55:00+00:00",
    ]
    grid = body["frames"][2]["mm_h"]
    assert (body["rows"], body["cols"]) == (25, 25) == (len(grid), len(grid[0]))
    # 150 hundredths of a millimetre in 5 minutes = 1.5 mm per 5 min = 18 mm/h
    assert grid[12][11] == 18.0
    assert grid[0][0] == 0
    assert body["frames"][0]["mm_h"][12][10] == 0


def test_asks_bright_sky_once_per_five_minutes(brightsky):
    client.get("/api/radar")
    client.get("/api/radar")
    assert len(brightsky.requests) == 1
    q = brightsky.requests[0].url.params
    assert q["format"] == "plain"
    assert q["date"].endswith(
        ("0+00:00", "5+00:00")
    )  # from now on, on the 5-minute step
    assert float(q["lat"]) == pytest.approx(49.1417)
    assert float(q["distance"]) >= 10000


@pytest.mark.parametrize(
    "answer",
    [
        lambda request: httpx.Response(500),
        lambda request: httpx.Response(200, json={"radar": []}),
        lambda request: httpx.Response(200, text="not json"),
    ],
)
def test_bright_sky_down_or_broken_is_502_and_not_cached(brightsky, answer):
    brightsky.answer = answer
    assert client.get("/api/radar").status_code == 502
    brightsky.answer = lambda request: httpx.Response(200, json=RECORDED)
    assert client.get("/api/radar").status_code == 200


def test_slow_bright_sky_is_502(brightsky):
    def timeout(request):
        raise httpx.ReadTimeout("slow", request=request)

    brightsky.answer = timeout
    assert client.get("/api/radar").status_code == 502


def test_demo_rain_moves_across_the_city_without_asking_bright_sky(brightsky):
    body = client.get("/api/radar?demo=1").json()
    assert brightsky.requests == []
    assert body["demo"] is True
    frames = body["frames"]
    assert len(frames) == 25  # two hours in 5-minute steps
    wettest = [
        max(range(body["cols"]), key=lambda c: max(row[c] for row in f["mm_h"]))
        for f in frames
    ]
    assert wettest[0] < wettest[12] < wettest[-1]  # the front moves from west to east
    assert max(max(row) for row in frames[12]["mm_h"]) > 2  # real rain, not a drizzle
