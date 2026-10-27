import pytest
from fastapi.testclient import TestClient

from app import shade
from app.main import app

client = TestClient(app)


@pytest.fixture
def no_full_data(tmp_path, monkeypatch):
    """No LIVE_DATA_DIR and no data/processed/live: the committed sample is used."""
    monkeypatch.delenv("LIVE_DATA_DIR", raising=False)
    monkeypatch.setattr(shade, "LIVE_DIR", tmp_path / "missing")
    shade.get_data.cache_clear()
    shade.shadow_tile.cache_clear()
    yield
    shade.get_data.cache_clear()
    shade.shadow_tile.cache_clear()


@pytest.mark.usefixtures("no_full_data")
def test_falls_back_to_the_committed_sample():
    assert shade.data_source() == ("sample", shade.SAMPLE_DIR)
    assert client.get("/api/health").json() == {"status": "ok", "data": "sample"}


@pytest.mark.usefixtures("no_full_data")
def test_routes_in_the_sample_area():
    # Marktplatz -> Kiliansplatz, both inside data/sample/live
    q = {"from": "9.2185,49.1424", "to": "9.2215,49.1405", "time": "2026-07-15T15:00"}
    r = client.get("/api/route", params=q)
    assert r.status_code == 200, r.text
    assert r.json()["cool_safe"]["length_m"] > 100


def test_live_data_dir_wins(live_data):
    assert shade.data_source() == ("full", live_data)
    assert client.get("/api/health").json()["data"] == "full"


def test_reports_missing_data(tmp_path, monkeypatch):
    monkeypatch.delenv("LIVE_DATA_DIR", raising=False)
    monkeypatch.setattr(shade, "LIVE_DIR", tmp_path / "missing")
    monkeypatch.setattr(shade, "SAMPLE_DIR", tmp_path / "missing_sample")
    assert shade.data_source() == ("missing", tmp_path / "missing")
