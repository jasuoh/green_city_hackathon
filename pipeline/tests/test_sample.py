import pandas as pd
import pytest
import shapely
from shapely.geometry import LineString, Point, box

from shademap import config as C
from shademap.export_sample import MAX_BYTES, clip_live


def wkb(geoms):
    return shapely.to_wkb(list(geoms))


def write_network(path, net, edges):
    # edge 0 has two sample lines, edge 1 one
    pd.DataFrame({"u": [1, 3], "v": [2, 4], "geometry": wkb(edges), "lonlat": wkb(edges)}).to_parquet(
        path / f"{net}_edges.parquet"
    )
    pd.DataFrame({"edge": [1, 0, 0]}).to_parquet(path / f"{net}_lines.parquet")
    pd.DataFrame({"x": [500, 10, 30, 20, 40], "y": [500, 10, 10, 12, 12], "line": [0, 1, 1, 2, 2]}).to_parquet(
        path / f"{net}_points.parquet"
    )


def write_live(path):
    # bike: edge 0 inside the box, edge 1 outside; walk: both inside
    write_network(path, "bike", [LineString([(10, 10), (50, 10)]), LineString([(500, 500), (540, 500)])])
    write_network(path, "walk", [LineString([(10, 10), (50, 10)]), LineString([(60, 60), (90, 60)])])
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
    # the walk network is clipped on its own
    assert pd.read_parquet(dst / "walk_edges.parquet").u.tolist() == [1, 3]
    assert pd.read_parquet(dst / "walk_lines.parquet").edge.tolist() == [1, 0, 0]
    assert len(pd.read_parquet(dst / "walk_points.parquet")) == 5


def test_clip_live_keeps_edges_crossing_the_border_and_ignores_the_index(tmp_path):
    src, dst = tmp_path / "src", tmp_path / "dst"
    src.mkdir()
    write_live(src)
    # the edge outside the box now crosses its border; rows carry index labels other than 0, 1
    e = pd.read_parquet(src / "bike_edges.parquet")
    e["geometry"] = wkb([LineString([(10, 10), (50, 10)]), LineString([(90, 50), (200, 50)])])
    e.index = [7, 3]
    e.to_parquet(src / "bike_edges.parquet")

    clip_live(src, dst, box(0, 0, 100, 100), margin=50)

    assert pd.read_parquet(dst / "bike_edges.parquet").u.tolist() == [1, 3]
    assert pd.read_parquet(dst / "bike_lines.parquet").edge.tolist() == [1, 0, 0]
    assert pd.read_parquet(dst / "bike_points.parquet").line.tolist() == [0, 1, 1, 2, 2]


def test_clip_live_without_live_data_says_how_to_get_it(tmp_path):
    with pytest.raises(SystemExit, match="export_live"):
        clip_live(tmp_path / "missing", tmp_path / "dst", box(0, 0, 100, 100))


def test_clip_live_stops_on_a_half_written_live_bundle(tmp_path):
    src = tmp_path / "src"
    src.mkdir()
    write_live(src)
    (src / "walk_lines.parquet").unlink()  # export_live writes walk_lines last
    with pytest.raises(SystemExit, match="walk_lines"):
        clip_live(src, tmp_path / "dst", box(0, 0, 100, 100))
    assert not (tmp_path / "dst").exists()


def test_clip_live_clips_green_areas_to_the_box(tmp_path):
    src, dst = tmp_path / "src", tmp_path / "dst"
    src.mkdir()
    write_live(src)
    parks = [box(50, 50, 150, 150), box(800, 800, 900, 900)]  # half inside, far away
    pd.DataFrame({"geometry": wkb(parks), "kind": ["park", "wood"]}).to_parquet(src / "green.parquet")

    clip_live(src, dst, box(0, 0, 100, 100), margin=50)

    g = pd.read_parquet(dst / "green.parquet")
    assert g.kind.tolist() == ["park"]
    assert shapely.from_wkb(g.geometry.iloc[0]).equals(box(50, 50, 100, 100))


def test_clip_live_without_green_areas_still_works(tmp_path):
    src, dst = tmp_path / "src", tmp_path / "dst"
    src.mkdir()
    write_live(src)  # a live bundle from before green.parquet existed

    clip_live(src, dst, box(0, 0, 100, 100), margin=50)

    assert (dst / "walk_lines.parquet").exists() and not (dst / "green.parquet").exists()


def test_sample_has_green_areas():
    path = C.SAMPLE / "live" / "green.parquet"
    g = pd.read_parquet(path)
    assert len(g) >= 1
    assert set(g.kind) <= {"park", "meadow", "wood", "garden"}
    assert path.stat().st_size < MAX_BYTES
