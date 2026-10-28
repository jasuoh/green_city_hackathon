import pytest
import shapely
from fastapi.testclient import TestClient

from app import shade
from app.main import app
from app.shade import TILE_LAT, TILE_LON
from tests.conftest import lonlat

client = TestClient(app)


def tile_of(lon, lat):
    return int(lon // TILE_LON), int(lat // TILE_LAT)


@pytest.mark.usefixtures("live_data")
def test_tile_with_building_has_shadow():
    x, y = tile_of(*lonlat(3))
    r = client.get(f"/api/shadows/{x}/{y}", params={"time": "2026-07-15T15:00"})
    assert r.status_code == 200
    feat = r.json()
    assert feat["type"] == "Feature" and feat["properties"]["elevation"] > 40
    assert not shapely.from_geojson(r.text).is_empty


@pytest.mark.usefixtures("live_data")
def test_night_tile_is_all_shadow_and_far_tile_is_empty():
    x, y = tile_of(*lonlat(3))
    night = shapely.from_geojson(
        client.get(f"/api/shadows/{x}/{y}", params={"time": "2026-07-15T23:30"}).text
    )
    assert abs(night.area - TILE_LON * TILE_LAT) < 1e-9
    far = client.get(f"/api/shadows/{x + 50}/{y}", params={"time": "2026-07-15T15:00"})
    assert far.status_code == 200 and far.json()["geometry"] is None


@pytest.mark.usefixtures("live_data")
def test_map_tiles_draw_the_trunk_shadows(monkeypatch):
    seen = {}

    def spy(sources, area, elev, azim, trunks=False):
        seen["trunks"] = trunks
        return shapely.Polygon()

    monkeypatch.setattr(shade, "shadow_union", spy)
    x, y = tile_of(*lonlat(3))
    client.get(f"/api/shadows/{x}/{y}", params={"time": "2026-07-15T14:00"})
    assert seen == {"trunks": True}
