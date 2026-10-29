import json

import pandas as pd
import pyproj
from shapely.geometry import Point, box
from test_sample import write_live

from shademap import clip
from shademap import config as C


def test_demo_box_covers_the_demo_places_with_room_around_them():
    places = {p["id"]: p for p in json.loads((C.REPO / "backend" / "app" / "places.json").read_text("utf-8"))}
    to_utm = pyproj.Transformer.from_crs(4326, 25832, always_xy=True)
    inner = clip.demo_box().buffer(-150)
    for pid in ("marktplatz", "experimenta", "harmonie", "programmierschule-42"):
        assert inner.contains(Point(to_utm.transform(places[pid]["lon"], places[pid]["lat"]))), pid


def test_demo_clips_and_marks_the_bundle(tmp_path, monkeypatch):
    src, dst = tmp_path / "src", tmp_path / "dst"
    src.mkdir()
    write_live(src)
    monkeypatch.setattr(clip, "demo_box", lambda bbox: box(0, 0, 100, 100))

    clip.demo(src, dst, (1, 2, 3, 4))

    assert pd.read_parquet(dst / "bike_edges.parquet").u.tolist() == [1]
    assert json.loads((dst / clip.DEMO_MARKER).read_text())["bbox_wgs84"] == [1, 2, 3, 4]
