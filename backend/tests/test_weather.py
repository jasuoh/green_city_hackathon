import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app import geocode, weather
from app.main import app

client = TestClient(app)
# Bright Sky /weather for the Marktplatz on 2026-10-28, recorded on that day and trimmed:
# hours until 12:00 observed (Heilbronn/Neckar station), later hours DWD forecast.
RECORDED = json.loads(
    (Path(__file__).parent / "data" / "brightsky_weather.json").read_text(
        encoding="utf-8"
    )
)
DAY = "2026-10-28"


class FakeBrightSky(list):
    """The requests Bright Sky received; `answer` sets how it replies (recorded day by default)."""

    def __init__(self):
        super().__init__()
        self.answer = lambda request: httpx.Response(200, json=RECORDED)

    def __call__(self, request):
        self.append(request)
        return self.answer(request)


@pytest.fixture
def brightsky(monkeypatch):
    fake = FakeBrightSky()
    monkeypatch.setattr(
        weather, "client", httpx.Client(transport=httpx.MockTransport(fake))
    )
    monkeypatch.setattr(weather, "MIN_INTERVAL", 0.0)
    weather.clear_cache()
    yield fake
    weather.clear_cache()


def get(date=DAY):
    return client.get("/api/weather", params={"date": date})


def test_one_day_has_24_hours_with_every_field(brightsky):
    r = get()
    assert r.status_code == 200
    d = r.json()
    assert d["date"] == DAY
    assert d["attribution"] == "Datenbasis: Deutscher Wetterdienst (via Bright Sky)"
    assert [h["time"] for h in d["hours"]] == [f"{h:02d}:00" for h in range(24)]
    h15 = d["hours"][15]
    assert h15 == {
        "time": "15:00",
        "timestamp": "2026-10-28T15:00:00+01:00",
        "temperature_c": 12.5,
        "cloud_cover": 63,
        "precipitation_mm": 0.0,
        "precipitation_probability": 1,
        "sunshine_min": 26,
        "wind_speed_kmh": 13.0,
        "wind_direction": 294,
        "condition": "dry",
        "icon": "partly-cloudy-day",
        "observed": False,
    }
    q = brightsky[0].url.params
    assert q["lat"] == "49.1417" and q["lon"] == "9.2193"
    assert q["date"] == DAY and q["tz"] == "Europe/Berlin"


def test_measured_hours_are_observed_and_have_no_probability(brightsky):
    hours = get().json()["hours"]
    assert hours[3]["observed"] is True
    assert hours[3]["precipitation_probability"] is None
    assert hours[20]["observed"] is False


def test_same_day_is_asked_once(brightsky):
    assert get().status_code == 200
    assert get().status_code == 200
    assert len(brightsky) == 1


def test_cache_expires(brightsky, monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(weather, "_now", lambda: now[0])
    get()
    now[0] += weather.TTL + 1
    get()
    assert len(brightsky) == 2


def recorded_for(request):
    """The recorded day, moved to the requested date."""
    body = json.dumps(RECORDED).replace(DAY, request.url.params["date"])
    return httpx.Response(
        200, content=body, headers={"content-type": "application/json"}
    )


def test_cache_keeps_at_most_cache_size_days(brightsky, monkeypatch):
    monkeypatch.setattr(weather, "CACHE_SIZE", 2)
    brightsky.answer = recorded_for
    for date in ("2026-10-28", "2026-10-29", "2026-10-30", "2026-10-28"):
        get(date)
    assert len(brightsky) == 4  # 2026-10-28 was evicted by the third day


def test_no_data_for_the_day_is_404(brightsky):
    brightsky.answer = lambda req: httpx.Response(
        404, json={"title": "Not Found", "detail": "No sources match your criteria"}
    )
    assert get("2027-06-01").status_code == 404


def test_slow_bright_sky_is_502_and_not_cached(brightsky):
    def timeout(request):
        raise httpx.ReadTimeout("timed out", request=request)

    brightsky.answer = timeout
    r = get()
    assert r.status_code == 502 and "weather" in r.json()["detail"]
    brightsky.answer = lambda req: httpx.Response(200, json=RECORDED)
    assert get().status_code == 200
    assert len(brightsky) == 2


@pytest.mark.parametrize(
    "answer",
    [
        lambda req: httpx.Response(503, text="<html>busy</html>"),
        lambda req: httpx.Response(200, json={"weather": [{"timestamp": "x"}]}),
    ],
)
def test_broken_answer_is_502(brightsky, answer):
    brightsky.answer = answer
    assert get().status_code == 502


@pytest.mark.parametrize("date", ["28.10.2026", "2026-13-01", ""])
def test_bad_date_is_422(brightsky, date):
    assert get(date).status_code == 422
    assert brightsky == []


def test_the_night_the_clocks_go_back_has_25_distinct_hours(brightsky):
    day = "2026-10-25"
    stamps = [f"{day}T{h:02d}:00:00+02:00" for h in range(3)] + [
        f"{day}T{h:02d}:00:00+01:00" for h in range(2, 24)
    ]
    rows = [dict(RECORDED["weather"][15], timestamp=t) for t in stamps]
    brightsky.answer = lambda req: httpx.Response(
        200, json={"weather": rows, "sources": RECORDED["sources"]}
    )
    hours = get(day).json()["hours"]
    assert len(hours) == 25
    assert [h["time"] for h in hours].count("02:00") == 2
    assert len({h["timestamp"] for h in hours}) == 25


def test_missing_values_stay_null(brightsky):
    row = dict(RECORDED["weather"][3])
    for k in ("cloud_cover", "sunshine", "condition", "temperature", "wind_speed"):
        row[k] = None
    brightsky.answer = lambda req: httpx.Response(
        200, json={"weather": [row], "sources": RECORDED["sources"]}
    )
    (h,) = get().json()["hours"]
    assert h["cloud_cover"] is None and h["sunshine_min"] is None
    assert h["condition"] is None and h["temperature_c"] is None


def test_unknown_source_type_counts_as_observed_only_if_not_forecast(brightsky):
    sources = [dict(s, observation_type="synop") for s in RECORDED["sources"]]
    brightsky.answer = lambda req: httpx.Response(
        200, json={"weather": RECORDED["weather"], "sources": sources}
    )
    assert all(h["observed"] for h in get().json()["hours"])


@pytest.mark.parametrize("date", ["1900-01-01", "2100-01-01"])
def test_dates_without_data_are_404_without_asking(brightsky, date):
    assert get(date).status_code == 404
    assert brightsky == []


def test_cache_hit_refreshes_the_day(brightsky, monkeypatch):
    monkeypatch.setattr(weather, "CACHE_SIZE", 2)
    brightsky.answer = recorded_for
    for date in ("2026-10-28", "2026-10-29", "2026-10-28", "2026-10-30", "2026-10-28"):
        get(date)
    assert len(brightsky) == 3  # 2026-10-28 stayed, 2026-10-29 was evicted


def test_real_client_identifies_itself_and_times_out():
    assert weather.client.headers["User-Agent"] == geocode.USER_AGENT
    assert weather.client.timeout.read == weather.TIMEOUT


def test_hour_from_an_unknown_source_counts_as_forecast(brightsky):
    row = dict(RECORDED["weather"][3], source_id=999999)
    brightsky.answer = lambda req: httpx.Response(
        200, json={"weather": [row], "sources": RECORDED["sources"]}
    )
    (h,) = get().json()["hours"]
    assert h["observed"] is False
