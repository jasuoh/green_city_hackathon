import pandas as pd
import pytest
import shapely
from fastapi.testclient import TestClient

from app import shade
from app.main import app
from tests.conftest import TO_LONLAT, X0, Y0, lonlat
from tests.test_sample_data import no_full_data  # noqa: F401 (fixture)
from tests.test_shadows import tile_of

client = TestClient(app)
EMPTY = {"type": "FeatureCollection", "features": []}


@pytest.fixture
def danger_data(live_data):
    """The test bundle with a measured danger spot on A -> B."""
    path = live_data / "bike_edges.parquet"
    e = pd.read_parquet(path)
    e.loc[0, ["has_danger", "crit_danger"]] = [True, 0.8]
    e.loc[1, ["has_danger", "crit_danger"]] = [True, 0.3]  # below the threshold
    e.to_parquet(path)
    shade.reset()
    return live_data


def box_of(x, y):
    return shapely.box(
        x * shade.TILE_LON,
        y * shade.TILE_LAT,
        (x + 1) * shade.TILE_LON,
        (y + 1) * shade.TILE_LAT,
    )


@pytest.mark.usefixtures("live_data")
def test_buildings_in_the_tile_of_their_centre():
    x, y = tile_of(*TO_LONLAT.transform(X0 + 150, Y0 + 50))
    r = client.get(f"/api/buildings/{x}/{y}")
    assert r.status_code == 200
    (feat,) = r.json()["features"]
    assert feat["properties"] == {"height": 10.0, "min_height": 0.0}
    # whole footprint, not clipped to the tile
    assert shapely.from_geojson(r.text).area > 0


@pytest.mark.usefixtures("live_data")
def test_tile_without_buildings_is_empty():
    x, y = tile_of(*lonlat(3))
    r = client.get(f"/api/buildings/{x + 50}/{y}")
    assert r.status_code == 200 and r.json() == EMPTY


@pytest.mark.usefixtures("danger_data")
def test_danger_spots_are_clipped_to_the_tile():
    a, b = lonlat(1), lonlat(2)
    x, y = tile_of((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    r = client.get(f"/api/danger/{x}/{y}")
    assert r.status_code == 200
    (feat,) = r.json()["features"]
    assert feat["properties"] == {"crit_danger": 0.8}
    line = shapely.geometry.shape(feat["geometry"])
    assert line.length > 0 and box_of(x, y).buffer(1e-9).covers(line)


@pytest.mark.usefixtures("live_data")
def test_tile_without_danger_spots_is_empty():
    x, y = tile_of(*lonlat(1))
    assert client.get(f"/api/danger/{x}/{y}").json() == EMPTY


@pytest.mark.usefixtures("no_full_data")
def test_sample_has_lod2_buildings_and_danger_spots():
    x, y = tile_of(9.2185, 49.1424)  # Marktplatz
    feats = client.get(f"/api/buildings/{x}/{y}").json()["features"]
    assert len(feats) > 100
    assert all(f["properties"]["height"] > 0 for f in feats)
    total = 0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            total += len(
                client.get(f"/api/danger/{x + dx}/{y + dy}").json()["features"]
            )
    assert total > 0


def test_missing_data_is_503(tmp_path, monkeypatch):
    monkeypatch.setenv("LIVE_DATA_DIR", str(tmp_path))
    shade.reset()
    try:
        assert client.get("/api/buildings/1536/12285").status_code == 503
        assert client.get("/api/danger/1536/12285").status_code == 503
    finally:
        shade.reset()
