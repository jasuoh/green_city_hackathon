"""Inputs for shade on request (shademap.live, backend):  python -m shademap.export_live

Everything that does not depend on the date or time, written once after run_all:

data/processed/live/
  faces.parquet        LoD2 faces: geometry (3D polygon), ground_z
  blocks.parquet       buildings without LoD2: geometry (footprint), height, min_h
  trees.parquet        geometry (point), crown_d, height
  green.parquet        geometry (polygon), kind: park, meadow, wood, garden or water (shademap.green)
  bike_edges.parquet   u, v, length, time_s, crit_danger, crit_pm, crit_rough, has_danger,
                       has_pm, pm25 (median µg/m³, NaN if not measured),
                       geometry (line), lonlat (the same line in EPSG:4326)
  bike_points.parquet  x, y, line: sample points of edges.sample_lines (right-hand side for bike)
  bike_lines.parquet   edge: row in bike_edges of each sample line
  walk_edges.parquet   u, v, length, time_s, geometry, lonlat: one row per way segment, usable in
                       both directions (the backend adds the reverse)
  walk_points.parquet  x, y, line: sample points (centre line and both street sides)
  walk_lines.parquet   edge: row in walk_edges of each sample line
Geometries are WKB, EPSG:25832 unless noted.
"""

import geopandas as gpd
import numpy as np
import osmnx as ox
import pandas as pd
import shapely

from . import config as C
from . import download, green, lod2
from . import edges as E
from .bike import DEFAULT_SPEED


def _write(df, path):
    df.to_parquet(path, index=False)
    print(f"  {path.relative_to(C.REPO)}: {len(df)} rows, {path.stat().st_size / 1e6:.1f} MB")


def pm_columns(has_pm, pm25):
    """has_pm as bool (atrai.py: at least 3 readings) and pm25, NaN where not measured."""
    has = np.asarray(has_pm).astype(str) == "True"
    return has, np.where(has, np.asarray(pm25, float), np.nan)


def main(out=C.OUT):
    live = out / "live"
    live.mkdir(parents=True, exist_ok=True)
    area = download.boundary().geometry.iloc[0]

    lb, faces = lod2.load(area)  # the same faces as in run_all
    faces = faces.merge(lb[["bid", "ground_z"]], on="bid")
    _write(
        pd.DataFrame({"geometry": shapely.to_wkb(faces.geometry.values), "ground_z": faces.ground_z}),
        live / "faces.parquet",
    )
    bld = gpd.read_file(out / "buildings_heights.gpkg")
    ob = bld[bld.height_source != "lod2"]
    _write(
        pd.DataFrame({"geometry": shapely.to_wkb(ob.geometry.values), "height": ob.height, "min_h": ob.min_h}),
        live / "blocks.parquet",
    )
    tr = gpd.read_file(out / "trees.gpkg")
    _write(
        pd.DataFrame({"geometry": shapely.to_wkb(tr.geometry.values), "crown_d": tr.crown_d, "height": tr.height}),
        live / "trees.parquet",
    )
    gr = green.areas(C.PBF_PATH, area)
    _write(pd.DataFrame({"geometry": shapely.to_wkb(gr.geometry.values), "kind": gr.kind}), live / "green.parquet")

    # The graph again (as in run_all), because the sample points need the street width.
    area4326 = gpd.GeoSeries([area], crs=C.CRS).to_crs(4326).iloc[0]
    ed = ox.graph_to_gdfs(E.load_graph(area4326, "bike"), nodes=False).reset_index()
    cols = ["u", "v", "key", "highway", "atrai_speed", "crit_danger", "crit_pm", "crit_rough", "has_danger"]
    cols += ["has_pm", "atrai_pm25"]
    attrs = gpd.read_file(out / "edges_bike.gpkg", columns=cols, ignore_geometry=True)
    # highway from run_all's output: osmnx joins merged tags in no fixed order, and the first tag
    # decides where an edge is sampled (edges.sample_lines)
    attrs["highway"] = attrs.highway.str.split(";")
    e = ed[["u", "v", "key", "length", "width", "geometry"]].merge(
        attrs, on=["u", "v", "key"], how="left", validate="one_to_one"
    )
    if e.crit_danger.isna().any():
        raise SystemExit("edges_bike.gpkg does not match the bike graph: run run_all again")
    v = e.atrai_speed.to_numpy(float)
    speed = np.where((v >= 5) & (v <= 35), v, DEFAULT_SPEED)
    length = e["length"].to_numpy(float)
    has_pm, pm25 = pm_columns(e.has_pm, e.atrai_pm25)
    _write(
        pd.DataFrame(
            {
                "u": e.u,
                "v": e.v,
                "length": length.round(1),
                "time_s": (length / (speed / 3.6)).round(1),
                "crit_danger": e.crit_danger,
                "crit_pm": e.crit_pm,
                "crit_rough": e.crit_rough,
                "has_danger": e.has_danger.astype(str).eq("True"),
                "has_pm": has_pm,
                "pm25": pm25,
                "geometry": shapely.to_wkb(e.geometry.values),
                "lonlat": shapely.to_wkb(e.to_crs(4326).geometry.values),
            }
        ),
        live / "bike_edges.parquet",
    )
    pts, line_id, edge_row = E.sample_lines(e, mode="bike")
    xy = shapely.get_coordinates(pts)
    _write(pd.DataFrame({"x": xy[:, 0], "y": xy[:, 1], "line": line_id.astype(np.int32)}), live / "bike_points.parquet")
    _write(pd.DataFrame({"edge": edge_row.astype(np.int32)}), live / "bike_lines.parquet")
    walk(area4326, out, live)


def walk(area4326, out, live):
    ed = ox.graph_to_gdfs(E.load_graph(area4326, "walk"), nodes=False).reset_index()
    # the walk graph has every edge in both directions; keep one (the backend adds the reverse).
    # Loops (u == v) are dropped: a shortest route never uses them.
    ed = ed[ed.u < ed.v]
    attrs = gpd.read_file(out / "edges_shade.gpkg", columns=["u", "v", "key", "highway"], ignore_geometry=True)
    attrs["highway"] = attrs.highway.str.split(";")  # as for bike, see above
    e = ed[["u", "v", "key", "length", "width", "geometry"]].merge(
        attrs, on=["u", "v", "key"], how="left", validate="one_to_one"
    )
    if e.highway.isna().any():
        raise SystemExit("edges_shade.gpkg does not match the walk graph: run run_all again")
    length = e["length"].to_numpy(float)
    _write(
        pd.DataFrame(
            {
                "u": e.u,
                "v": e.v,
                "length": length.round(1),
                "time_s": (length / (C.WALK_SPEED / 3.6)).round(1),
                "geometry": shapely.to_wkb(e.geometry.values),
                "lonlat": shapely.to_wkb(e.to_crs(4326).geometry.values),
            }
        ),
        live / "walk_edges.parquet",
    )
    pts, line_id, edge_row = E.sample_lines(e, mode="walk")
    xy = shapely.get_coordinates(pts)
    _write(pd.DataFrame({"x": xy[:, 0], "y": xy[:, 1], "line": line_id.astype(np.int32)}), live / "walk_points.parquet")
    _write(pd.DataFrame({"edge": edge_row.astype(np.int32)}), live / "walk_lines.parquet")


if __name__ == "__main__":
    main()
