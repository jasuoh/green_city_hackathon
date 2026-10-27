import pandas as pd
import shapely
from shapely.geometry import LineString, Point, box

from shademap.export_sample import clip_live


def wkb(geoms):
    return shapely.to_wkb(list(geoms))


def write_live(path):
    # edge 0 inside the box, edge 1 outside; edge 0 has two sample lines, edge 1 one
    edges = [LineString([(10, 10), (50, 10)]), LineString([(500, 500), (540, 500)])]
    pd.DataFrame({"u": [1, 3], "v": [2, 4], "geometry": wkb(edges), "lonlat": wkb(edges)}).to_parquet(
        path / "bike_edges.parquet"
    )
    pd.DataFrame({"edge": [1, 0, 0]}).to_parquet(path / "bike_lines.parquet")
    pd.DataFrame({"x": [500, 10, 30, 20, 40], "y": [500, 10, 10, 12, 12], "line": [0, 1, 1, 2, 2]}).to_parquet(
        path / "bike_points.parquet"
    )
    # building 0 inside the margin (casts shadow into the box), building 1 far away
    blocks = [box(120, 0, 130, 10), box(800, 800, 810, 810)]
    pd.DataFrame({"geometry": wkb(blocks), "height": [10.0, 20.0], "min_h": [0.0, 0.0]}).to_parquet(
        path / "blocks.parquet"
    )
    pd.DataFrame({"geometry": wkb(blocks), "ground_z": [150.0, 160.0]}).to_parquet(path / "faces.parquet")
    trees = [Point(50, 50), Point(900, 900)]
    pd.DataFrame({"geometry": wkb(trees), "crown_d": [5.0, 6.0], "height": [8.0, 9.0]}).to_parquet(
        path / "trees.parquet"
    )


def test_clip_live_keeps_the_box_and_renumbers(tmp_path):
    src, dst = tmp_path / "src", tmp_path / "dst"
    src.mkdir()
    write_live(src)

    clip_live(src, dst, box(0, 0, 100, 100), margin=50)

    e = pd.read_parquet(dst / "bike_edges.parquet")
    assert e.u.tolist() == [1]
    assert pd.read_parquet(dst / "bike_lines.parquet").edge.tolist() == [0, 0]
    p = pd.read_parquet(dst / "bike_points.parquet")
    assert p.line.tolist() == [0, 0, 1, 1] and p.x.tolist() == [10, 30, 20, 40]
    assert pd.read_parquet(dst / "blocks.parquet").height.tolist() == [10.0]
    assert pd.read_parquet(dst / "faces.parquet").ground_z.tolist() == [150.0]
    assert pd.read_parquet(dst / "trees.parquet").height.tolist() == [8.0]
