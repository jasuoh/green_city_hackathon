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
    shade.reset()
    yield
    shade.reset()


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


@pytest.mark.usefixtures("no_full_data")
def test_serves_the_sample_files():
    assert client.get("/data/sample/bike_graph_sample.json").status_code == 200


def test_live_data_dir_wins(live_data):
    assert shade.data_source() == ("full", live_data)
    assert client.get("/api/health").json()["data"] == "full"


def test_a_clipped_demo_area_is_demo(live_data):
    # the Render deploy (DATA_AREA=demo): shademap.clip marks the bundle with demo.json
    (live_data / "demo.json").write_text("{}")
    assert shade.data_source() == ("demo", live_data)
    assert client.get("/api/health").json()["data"] == "demo"


def test_make_data_output_is_full(live_data, monkeypatch):
    monkeypatch.delenv("LIVE_DATA_DIR")
    monkeypatch.setattr(shade, "LIVE_DIR", live_data)
    assert shade.data_source() == ("full", live_data)


@pytest.mark.usefixtures("no_full_data")
def test_incomplete_make_data_output_falls_back_to_the_sample(live_data, monkeypatch):
    # export_live stopped half-way: the folder exists, bike_lines.parquet does not
    monkeypatch.delenv("LIVE_DATA_DIR")
    (live_data / "bike_lines.parquet").unlink()
    monkeypatch.setattr(shade, "LIVE_DIR", live_data)
    assert shade.data_source() == ("sample", shade.SAMPLE_DIR)


def test_incomplete_live_data_dir_is_missing(live_data):
    (live_data / "bike_lines.parquet").unlink()
    assert shade.data_source() == ("missing", live_data)


@pytest.mark.usefixtures("no_full_data")
def test_reports_missing_data(tmp_path, monkeypatch):
    monkeypatch.setattr(shade, "SAMPLE_DIR", tmp_path / "missing_sample")
    assert shade.data_source() == ("missing", tmp_path / "missing")
    assert client.get("/api/health").json()["data"] == "missing"


@pytest.mark.usefixtures("no_full_data")
def test_health_keeps_the_source_the_api_loaded(tmp_path, monkeypatch, live_data):
    # started on the sample, then `make data` finished: the API keeps the sample until a restart
    monkeypatch.delenv("LIVE_DATA_DIR")
    shade.get_data()
    monkeypatch.setattr(shade, "LIVE_DIR", live_data)
    assert client.get("/api/health").json()["data"] == "sample"


@pytest.mark.usefixtures("no_full_data")
def test_walks_in_the_sample_area():
    q = {"from": "9.2185,49.1424", "to": "9.2215,49.1405", "time": "2026-07-15T15:00"}
    r = client.get("/api/route", params={**q, "mode": "walk"})
    assert r.status_code == 200, r.text
    assert r.json()["cool_safe"]["length_m"] > 100
