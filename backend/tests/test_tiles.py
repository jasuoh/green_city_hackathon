import threading
import time

import numpy as np
import pandas as pd
import pytest
import shapely
from fastapi.testclient import TestClient
from shapely.geometry import Point, Polygon

from app import shade
from app.main import app
from tests.conftest import TO_LONLAT, X0, Y0, _wkb, lonlat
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


@pytest.fixture
def air_data(live_data):
    """The test bundle with fine dust measured on A -> B only (export_live columns)."""
    path = live_data / "bike_edges.parquet"
    e = pd.read_parquet(path)
    e["has_pm"] = [True, False, False, False]
    e["pm25"] = [12.34, float("nan"), float("nan"), float("nan")]
    e["crit_pm"] = [0.734, 0.5, 0.5, 0.5]  # unmeasured streets get the neutral median
    e.to_parquet(path)
    shade.reset()
    return live_data


@pytest.fixture
def lod2_data(live_data):
    """The test bundle with three LoD2 faces on 2 m high ground, far from the block."""
    x, y = X0 + 1000, Y0 + 1000
    roof = Polygon([(x, y, 12), (x + 20, y, 12), (x + 20, y + 10, 15), (x, y + 10, 15)])
    wall = Polygon([(x, y, 2), (x + 20, y, 2), (x + 20, y, 12), (x, y, 12)])
    ground = Polygon([(x, y, 2), (x + 20, y, 2), (x + 20, y + 10, 2), (x, y + 10, 2)])
    pd.DataFrame(
        {"geometry": _wkb([roof, wall, ground]), "ground_z": [2.0, 2.0, 2.0]}
    ).to_parquet(live_data / "faces.parquet")
    shade.reset()
    return x + 10, y + 5


@pytest.fixture
def tree_data(live_data):
    """The test bundle with two trees: one near node 1, one far away in another tile."""
    trees = [Point(X0 + 10, Y0 + 10), Point(X0 + 5000, Y0 + 5000)]
    pd.DataFrame(
        {"geometry": _wkb(trees), "crown_d": [8.04, 4.0], "height": [12.26, 6.0]}
    ).to_parquet(live_data / "trees.parquet")
    shade.reset()
    return [TO_LONLAT.transform(p.x, p.y) for p in trees]


@pytest.fixture
def green_data(live_data):
    """The test bundle with a park across the east border of node 1's tile and a far-away wood."""
    x, y = tile_of(*lonlat(1))
    lon, lat = (x + 1) * shade.TILE_LON, (y + 0.5) * shade.TILE_LAT  # on the border
    park = shapely.box(lon - 0.001, lat - 0.0005, lon + 0.001, lat + 0.0005)
    wood = shapely.box(lon + 0.05, lat, lon + 0.051, lat + 0.001)
    pd.DataFrame(
        {
            "geometry": _wkb(shade.geom_to_utm(np.array([park, wood]))),
            "kind": ["park", "wood"],
        }
    ).to_parquet(live_data / "green.parquet")
    shade.reset()
    return x, y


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


def test_lod2_roof_extruded_from_the_ground_walls_and_ground_dropped(lod2_data):
    x, y = tile_of(*TO_LONLAT.transform(*lod2_data))
    (feat,) = client.get(f"/api/buildings/{x}/{y}").json()["features"]
    assert feat["properties"] == {"height": 13.0, "min_height": 0.0}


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


@pytest.mark.usefixtures("air_data")
def test_air_shows_measured_streets_clipped_to_the_tile():
    a, b = lonlat(1), lonlat(2)
    x, y = tile_of((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    r = client.get(f"/api/air/{x}/{y}")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/geo+json"
    (feat,) = r.json()["features"]
    assert feat["properties"] == {"pm_rank": 0.73, "pm25": 12.3}
    line = shapely.geometry.shape(feat["geometry"])
    assert line.length > 0 and box_of(x, y).buffer(1e-9).covers(line)


@pytest.mark.usefixtures("air_data")
def test_air_leaves_out_unmeasured_streets():
    # A -> C and the rest of the detour were not measured; only A -> B may appear
    tiles = {tile_of(*lonlat(n)) for n in (1, 2, 3, 4)}
    feats = [
        f for x, y in tiles for f in client.get(f"/api/air/{x}/{y}").json()["features"]
    ]
    assert feats and all(f["properties"]["pm25"] == 12.3 for f in feats)


@pytest.mark.usefixtures("live_data")
def test_air_without_pm_columns_is_empty():
    # live data exported before has_pm and pm25 existed
    x, y = tile_of(*lonlat(1))
    r = client.get(f"/api/air/{x}/{y}")
    assert r.status_code == 200 and r.json() == EMPTY


@pytest.mark.usefixtures("live_data")
def test_tile_without_danger_spots_is_empty():
    x, y = tile_of(*lonlat(1))
    assert client.get(f"/api/danger/{x}/{y}").json() == EMPTY


def test_trees_tile_has_crown_and_height(tree_data):
    lon, lat = tree_data[0]
    x, y = tile_of(lon, lat)
    r = client.get(f"/api/trees/{x}/{y}")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/geo+json"
    (feat,) = r.json()["features"]
    assert feat["geometry"]["type"] == "Point"
    assert feat["geometry"]["coordinates"] == pytest.approx([lon, lat], abs=1e-6)
    assert feat["properties"] == {"crown_d": 8.0, "height": 12.3}
    (other,) = client.get("/api/trees/{}/{}".format(*tile_of(*tree_data[1]))).json()[
        "features"
    ]
    assert other["properties"] == {"crown_d": 4.0, "height": 6.0}


def test_tree_without_geometry_is_skipped(live_data):
    pd.DataFrame(
        {
            "geometry": [shapely.to_wkb(Point(X0 + 10, Y0 + 10)), None],
            "crown_d": [8.0, 5.0],
            "height": [12.0, 7.0],
        }
    ).to_parquet(live_data / "trees.parquet")
    shade.reset()
    x, y = tile_of(*TO_LONLAT.transform(X0 + 10, Y0 + 10))
    r = client.get(f"/api/trees/{x}/{y}")
    assert r.status_code == 200 and len(r.json()["features"]) == 1


@pytest.mark.usefixtures("live_data")
def test_tile_without_trees_is_empty():
    x, y = tile_of(*lonlat(1))
    r = client.get(f"/api/trees/{x}/{y}")
    assert r.status_code == 200 and r.json() == EMPTY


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


def test_green_tile_has_kind(green_data):
    x, y = green_data
    r = client.get(f"/api/green/{x}/{y}")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/geo+json"
    (feat,) = r.json()["features"]
    assert feat["properties"] == {"kind": "park"}
    assert feat["geometry"]["type"] in ("Polygon", "MultiPolygon")


def test_green_is_clipped_per_tile(green_data):
    x, y = green_data
    parts = []
    for tx in (x, x + 1):
        (feat,) = client.get(f"/api/green/{tx}/{y}").json()["features"]
        part = shapely.geometry.shape(feat["geometry"])
        assert part.area > 0 and box_of(tx, y).buffer(1e-9).covers(part)
        parts.append(part)
    # together the two parts are the whole park: no gap at the tile border
    assert shapely.union_all(parts).area == pytest.approx(0.002 * 0.001, rel=1e-3)


def test_green_city_wide_in_one_piece(green_data):
    r = client.get("/api/green")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/geo+json"
    feats = r.json()["features"]
    assert sorted(f["properties"]["kind"] for f in feats) == ["park", "wood"]
    # not clipped at tile borders: the park is whole (simplified by about a metre)
    park = next(f for f in feats if f["properties"]["kind"] == "park")
    area = shapely.geometry.shape(park["geometry"]).area
    assert area == pytest.approx(0.002 * 0.001, rel=0.05)


def test_missing_green_file_gives_empty_tiles(live_data):
    # live data from before green areas
    assert not (live_data / "green.parquet").exists()
    x, y = tile_of(*lonlat(1))
    r = client.get(f"/api/green/{x}/{y}")
    assert r.status_code == 200 and r.json() == EMPTY
    assert client.get("/api/green").json() == EMPTY
    assert client.get(f"/api/buildings/{x}/{y}").status_code == 200


@pytest.mark.usefixtures("no_full_data")
def test_sample_has_green_areas():
    x, y = tile_of(9.2185, 49.1424)  # Marktplatz
    feats = [
        f
        for dx in (-1, 0, 1)
        for dy in (-1, 0, 1)
        for f in client.get(f"/api/green/{x + dx}/{y + dy}").json()["features"]
    ]
    assert feats
    kinds = {f["properties"]["kind"] for f in feats}
    assert kinds <= {"park", "meadow", "wood", "garden", "water"}


@pytest.mark.usefixtures("no_full_data")
def test_sample_has_trees():
    x, y = tile_of(9.2185, 49.1424)  # Marktplatz
    total = sum(
        len(client.get(f"/api/trees/{x + dx}/{y + dy}").json()["features"])
        for dx in (-1, 0, 1)
        for dy in (-1, 0, 1)
    )
    assert total > 0


@pytest.mark.usefixtures("live_data")
@pytest.mark.parametrize(
    "layer", ["buildings", "danger", "trees", "air", "green", "shadows"]
)
def test_tile_outside_the_world_is_422(layer):
    query = "?time=2026-07-15T15:00" if layer == "shadows" else ""
    assert client.get(f"/api/{layer}/{10**400}/0{query}").status_code == 422
    assert client.get(f"/api/{layer}/0/-22501{query}").status_code == 422


def test_many_requests_on_a_cold_cache_build_once(live_data, monkeypatch):
    builds = []
    load = shade.load

    def slow_load(path):
        builds.append(path)
        time.sleep(0.2)
        return load(path)

    monkeypatch.setattr(shade, "load", slow_load)
    threads = [
        threading.Thread(target=shade.buildings_tile, args=(0, i)) for i in range(8)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(builds) == 1


def test_missing_data_is_503(tmp_path, monkeypatch):
    monkeypatch.setenv("LIVE_DATA_DIR", str(tmp_path))
    shade.reset()
    try:
        assert client.get("/api/buildings/1536/12285").status_code == 503
        assert client.get("/api/danger/1536/12285").status_code == 503
        assert client.get("/api/trees/1536/12285").status_code == 503
        assert client.get("/api/air/1536/12285").status_code == 503
        assert client.get("/api/green/1536/12285").status_code == 503
        assert client.get("/api/green").status_code == 503
    finally:
        shade.reset()
