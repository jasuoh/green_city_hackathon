"""Shade at any date and time: loads the inputs of shademap.export_live once, then computes per request.

The shadow geometry lives in the pipeline package (pipeline/shademap/live.py), so the pipeline and
the backend share one implementation.
"""

import json
import os
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
import pyproj
import shapely

REPO = Path(__file__).resolve().parents[2]
sys.path.append(str(REPO / "pipeline"))

from shademap.live import Network, Sources, shadow_union, sun_position

# Shadow tiles: a fixed lon/lat grid (about 440 × 445 m in Heilbronn), the frontend uses the same.
TILE_LON = 0.006
TILE_LAT = 0.004

_to_utm = pyproj.Transformer.from_crs(4326, 25832, always_xy=True)
_to_lonlat = pyproj.Transformer.from_crs(25832, 4326, always_xy=True)


class DataMissing(RuntimeError):
    pass


def to_utm(lon, lat):
    return _to_utm.transform(lon, lat)


def geom_to_lonlat(geom):
    return shapely.transform(
        geom, lambda c: np.c_[_to_lonlat.transform(c[:, 0], c[:, 1])]
    )


def geom_to_utm(geom):
    return shapely.transform(geom, lambda c: np.c_[_to_utm.transform(c[:, 0], c[:, 1])])


@dataclass
class LiveData:
    sources: Sources
    bike: Network
    # u, v, length, time_s, crit_*, has_danger; row = edge index of `bike`
    edges: pd.DataFrame
    lonlat: np.ndarray  # edge lines in EPSG:4326
    nodes: np.ndarray  # OSM node ids
    node_xy: np.ndarray  # node coordinates, EPSG:25832
    node_tree: shapely.STRtree


def _geoms(df, col="geometry"):
    return (
        shapely.from_wkb(df[col].to_numpy()) if len(df) else np.array([], dtype=object)
    )


LIVE_FILES = ("faces", "blocks", "trees", "bike_edges", "bike_points", "bike_lines")


def load(path):
    missing = [n for n in LIVE_FILES if not (path / f"{n}.parquet").exists()]
    if missing:
        raise DataMissing(
            f"Live data missing in {path} ({', '.join(missing)}): "
            "run `make data` and restart the server"
        )
    f, b, t, e, p, li = (pd.read_parquet(path / f"{n}.parquet") for n in LIVE_FILES)
    sources = Sources(
        faces=_geoms(f),
        ground_z=f.ground_z.to_numpy(float),
        blocks=_geoms(b),
        height=b.height.to_numpy(float),
        min_h=b.min_h.to_numpy(float),
        trees=_geoms(t),
        crown_d=t.crown_d.to_numpy(float),
        tree_h=t.height.to_numpy(float),
    )
    geoms = _geoms(e)
    bike = Network(
        geoms,
        shapely.points(p.x.to_numpy(), p.y.to_numpy()),
        p.line.to_numpy(),
        li.edge.to_numpy(),
    )
    # node coordinates from the edge end points
    ends = np.r_[
        shapely.get_coordinates(shapely.get_point(geoms, 0)),
        shapely.get_coordinates(shapely.get_point(geoms, -1)),
    ]
    ids = np.r_[e.u.to_numpy(), e.v.to_numpy()]
    nodes, first = np.unique(ids, return_index=True)
    node_xy = ends[first]
    return LiveData(
        sources=sources,
        bike=bike,
        edges=e.drop(columns=["geometry", "lonlat"]),
        lonlat=_geoms(e, "lonlat"),
        nodes=nodes,
        node_xy=node_xy,
        node_tree=shapely.STRtree(shapely.points(node_xy)),
    )


LIVE_DIR = REPO / "data" / "processed" / "live"  # `make data`
# committed, about 600 × 600 m around the Marktplatz
SAMPLE_DIR = REPO / "data" / "sample" / "live"


def _complete(path):
    return all((path / f"{n}.parquet").exists() for n in LIVE_FILES)


def data_source():
    """("full" | "sample" | "missing", folder): LIVE_DATA_DIR, else make data, else the sample.

    An incomplete make data folder (export_live stopped half-way) falls back to the sample;
    an incomplete LIVE_DATA_DIR is "missing", because it was asked for explicitly.
    """
    if os.environ.get("LIVE_DATA_DIR"):
        path = Path(os.environ["LIVE_DATA_DIR"])
        return ("full" if _complete(path) else "missing"), path
    if _complete(LIVE_DIR):
        return "full", LIVE_DIR
    if _complete(SAMPLE_DIR):
        return "sample", SAMPLE_DIR
    return "missing", LIVE_DIR


@lru_cache(maxsize=1)
def source():
    """data_source() fixed for the life of the process, so /api/health reports what the API uses."""
    return data_source()


@lru_cache(maxsize=1)
def get_data():
    return load(source()[1])


def reset():
    """Forget the chosen source, the loaded data and the shadow tiles (tests)."""
    for cached in (source, get_data, shadow_tile):
        cached.cache_clear()


@lru_cache(maxsize=2048)
def shadow_tile(x, y, when):
    """GeoJSON Feature with the shadow inside one grid tile (EPSG:4326); geometry null if none."""
    elev, azim = sun_position(when)
    tile = shapely.box(
        x * TILE_LON, y * TILE_LAT, (x + 1) * TILE_LON, (y + 1) * TILE_LAT
    )
    area = geom_to_utm(shapely.segmentize(tile, TILE_LAT / 4))
    union = shapely.simplify(shadow_union(get_data().sources, area, elev, azim), 0.3)
    geom = (
        None
        if union.is_empty
        else json.loads(shapely.to_geojson(geom_to_lonlat(union).intersection(tile)))
    )
    props = {"time": when, "elevation": round(elev, 2), "azimuth": round(azim, 2)}
    return {"type": "Feature", "properties": props, "geometry": geom}
