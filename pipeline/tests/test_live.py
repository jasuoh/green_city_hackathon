import numpy as np
import shapely
from shapely.geometry import LineString, box

from shademap.export_live import pm_columns
from shademap.live import Network, Sources, shadow_union, sun_position


def network(lines):
    """Edges with a sample point every metre along the centre line."""
    geoms = np.array(lines)
    pts, line_id = [], []
    for i, g in enumerate(geoms):
        p = shapely.line_interpolate_point(g, np.linspace(0, 1, int(g.length) + 1), normalized=True)
        pts.append(p)
        line_id.append(np.full(len(p), i))
    return Network(geoms, np.concatenate(pts), np.concatenate(line_id), np.arange(len(geoms)))


def sources(blocks=(), height=10.0):
    empty = np.array([], dtype=object)
    blocks = np.array(blocks, dtype=object)
    return Sources(
        faces=empty,
        ground_z=np.array([]),
        blocks=blocks,
        height=np.full(len(blocks), height),
        min_h=np.zeros(len(blocks)),
        trees=empty,
        crown_d=np.array([]),
        tree_h=np.array([]),
    )


def test_sun_position_any_date():
    noon_summer = sun_position("2026-07-15T13:30")
    noon_winter = sun_position("2026-12-21T12:30")
    assert 60 < noon_summer[0] < 66 and 15 < noon_winter[0] < 19  # elevation at 49° N
    assert 170 < noon_summer[1] < 190  # sun in the south
    assert sun_position("2026-07-15T23:00")[0] < 0


def test_edge_under_building_is_shaded_far_edge_is_not():
    net = network([LineString([(0, 0), (100, 0)]), LineString([(0, 500), (100, 500)])])
    src = sources([box(-10, -10, 110, 10)])
    idx, shade = net.shade(src, box(-50, -50, 150, 550), elev=45.0, azim=180.0)
    assert list(idx) == [0, 1]
    assert shade[0] == 1.0 and shade[1] == 0.0


def test_partial_shade_and_only_edges_in_area():
    net = network([LineString([(0, 0), (100, 0)]), LineString([(5000, 0), (5100, 0)])])
    src = sources([box(0, -10, 50, -5)])  # shadow falls north (sun in the south) over half the edge
    idx, shade = net.shade(src, box(-10, -10, 110, 10), elev=45.0, azim=180.0)
    assert list(idx) == [0]
    assert 0.45 < shade[0] < 0.55


def test_night_is_full_shade():
    net = network([LineString([(0, 0), (100, 0)])])
    _, shade = net.shade(sources(), box(-10, -10, 110, 10), elev=-5.0, azim=300.0)
    assert shade[0] == 1.0


def test_no_sources_means_full_sun():
    net = network([LineString([(0, 0), (100, 0)])])
    _, shade = net.shade(sources(), box(-10, -10, 110, 10), elev=45.0, azim=180.0)
    assert shade[0] == 0.0


def test_shadow_union_is_clipped_to_area():
    src = sources([box(0, 0, 10, 10)])
    area = box(-50, -50, 50, 50)
    u = shadow_union(src, area, elev=45.0, azim=180.0)
    assert abs(u.area - 200.0) < 1e-6  # footprint + 10 m shadow to the north
    assert shadow_union(src, area, elev=-1.0, azim=0.0).equals(area)
    assert shadow_union(src, box(500, 500, 600, 600), elev=45.0, azim=180.0).is_empty


def test_trunk_shadows_only_on_request_and_merged_with_the_rest():
    empty = np.array([], dtype=object)
    src = Sources(
        faces=empty,
        ground_z=np.array([]),
        blocks=np.array([box(-20, 3, 20, 4)], dtype=object),  # a wall the trunk shadow crosses
        height=np.array([1.0]),
        min_h=np.array([0.0]),
        trees=np.array([shapely.Point(0, 0)], dtype=object),
        crown_d=np.array([4.0]),
        tree_h=np.array([10.0]),
    )
    area = box(-50, -50, 50, 50)
    plain = shadow_union(src, area, elev=45.0, azim=180.0)
    drawn = shadow_union(src, area, elev=45.0, azim=180.0, trunks=True)
    on_trunk = shapely.Point(0, 2)
    assert not plain.contains(on_trunk)  # routing: crowns only
    assert drawn.contains(on_trunk)
    assert plain.difference(drawn).area < 1e-9  # one polygon: overlaps are counted once
    assert shapely.get_num_geometries(drawn) == 1


def test_reach_uses_each_buildings_own_ground():
    # tall wall on low ground south of the edge, small shed on a hill far away
    wall = shapely.Polygon([(0, -8, 100), (100, -8, 100), (100, -8, 110), (0, -8, 110)])
    shed = shapely.Polygon([(0, 900, 300), (1, 900, 300), (1, 900, 301), (0, 900, 301)])
    src = Sources(
        faces=np.array([wall, shed]),
        ground_z=np.array([100.0, 300.0]),
        blocks=np.array([], dtype=object),
        height=np.array([]),
        min_h=np.array([]),
        trees=np.array([], dtype=object),
        crown_d=np.array([]),
        tree_h=np.array([]),
    )
    net = network([LineString([(10, 0), (90, 0)])])
    _, shade = net.shade(src, box(0, -1, 100, 1), elev=45.0, azim=180.0)
    assert shade[0] == 1.0  # the 10 m wall shades 10 m to the north


def test_pm25_is_nan_exactly_where_not_measured():
    # has_pm comes from edges_bike.gpkg as text; the third edge has a value from fewer than 3 readings
    has_pm, pm25 = pm_columns(["True", "False", "False", True], [12.34, np.nan, 40.0, 8.0])
    assert has_pm.dtype == bool and has_pm.tolist() == [True, False, False, True]
    assert np.array_equal(np.isnan(pm25), ~has_pm)
    assert pm25[0] == 12.34 and pm25[3] == 8.0
