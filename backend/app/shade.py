"""Shade at any date and time: loads the inputs of shademap.export_live once, then computes per request.

The shadow geometry lives in the pipeline package (pipeline/shademap/live.py), so the pipeline and
the backend share one implementation.
"""

import json
import os
import sys
import threading
from dataclasses import dataclass
from functools import lru_cache, wraps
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
class Graph:
    """One routing network (bike: directed; walk: each street once, reverse rows added on load)."""

    name: str  # "bike" | "walk"
    network: Network
    # u, v, length, time_s, crit_*, has_danger; row i < len(network.geoms) = edge i of `network`,
    # row i + len(network.geoms) = its reverse (walk only)
    edges: pd.DataFrame
    lonlat: np.ndarray  # edge lines in EPSG:4326, in the direction u -> v
    nodes: np.ndarray  # OSM node ids
    node_xy: np.ndarray  # node coordinates, EPSG:25832
    node_tree: shapely.STRtree
    measured: bool  # ATRAI danger data (bike only)

    def shade(self, sources, area, elev, azim):
        """Edge rows that intersect `area` (reverse rows included) and their shade 0..1."""
        sel, shade = self.network.shade(sources, area, elev, azim)
        n = len(self.network.geoms)
        if len(self.edges) > n:
            sel, shade = np.r_[sel, sel + n], np.r_[shade, shade]
        return sel, shade


@dataclass
class LiveData:
    sources: Sources
    bike: Graph
    walk: Graph | None  # None if export_live ran before the walk export existed
    # green areas in EPSG:4326 and their kind; None if export_live ran before green.parquet existed
    green: tuple[np.ndarray, np.ndarray] | None

    def graph(self, mode):
        g = self.bike if mode == "bike" else self.walk
        if g is None:
            raise DataMissing(
                "Walk network missing in the live data: run `make data` and restart the server"
            )
        return g


def _geoms(df, col="geometry"):
    return (
        shapely.from_wkb(df[col].to_numpy()) if len(df) else np.array([], dtype=object)
    )


LIVE_FILES = ("faces", "blocks", "trees", "bike_edges", "bike_points", "bike_lines")
WALK_FILES = ("walk_edges", "walk_points", "walk_lines")  # optional
GREEN_FILE = "green"  # optional


def _graph(name, e, p, li):
    geoms = _geoms(e)
    network = Network(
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
    edges = e.drop(columns=["geometry", "lonlat"])
    lonlat = _geoms(e, "lonlat")
    measured = name == "bike"
    if not measured:  # walk: usable in both directions, no danger data
        edges = pd.concat(
            [edges, edges.rename(columns={"u": "v", "v": "u"})], ignore_index=True
        )
        lonlat = np.r_[lonlat, shapely.reverse(lonlat)]
        edges[["crit_danger", "crit_pm", "crit_rough"]] = 0.0
        edges["has_danger"] = False
    return Graph(
        name=name,
        network=network,
        edges=edges,
        lonlat=lonlat,
        nodes=nodes,
        node_xy=node_xy,
        node_tree=shapely.STRtree(shapely.points(node_xy)),
        measured=measured,
    )


def load(path):
    missing = [n for n in LIVE_FILES if not (path / f"{n}.parquet").exists()]
    if missing:
        raise DataMissing(
            f"Live data missing in {path} ({', '.join(missing)}): "
            "run `make data` and restart the server"
        )
    f, b, t, e, p, li = (pd.read_parquet(path / f"{n}.parquet") for n in LIVE_FILES)
    walk = None
    if all((path / f"{n}.parquet").exists() for n in WALK_FILES):
        walk = _graph(
            "walk", *(pd.read_parquet(path / f"{n}.parquet") for n in WALK_FILES)
        )
    green = None
    if (path / f"{GREEN_FILE}.parquet").exists():
        g = pd.read_parquet(path / f"{GREEN_FILE}.parquet")
        green = (geom_to_lonlat(_geoms(g)), g.kind.to_numpy(str))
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
    return LiveData(
        sources=sources, bike=_graph("bike", e, p, li), walk=walk, green=green
    )


LIVE_DIR = REPO / "data" / "processed" / "live"  # `make data`
# committed, about 600 × 600 m around the Marktplatz
SAMPLE_DIR = REPO / "data" / "sample" / "live"


def _complete(path):
    return all((path / f"{n}.parquet").exists() for n in LIVE_FILES)


def _full_or_demo(path):
    # the Render deploy clips the city to a demo area (shademap.clip, Dockerfile DATA_AREA=demo)
    return "demo" if (path / "demo.json").exists() else "full"


def data_source():
    """("full" | "demo" | "sample" | "missing", folder): LIVE_DATA_DIR, else make data, else the sample.

    An incomplete make data folder (export_live stopped half-way) falls back to the sample;
    an incomplete LIVE_DATA_DIR is "missing", because it was asked for explicitly.
    """
    if os.environ.get("LIVE_DATA_DIR"):
        path = Path(os.environ["LIVE_DATA_DIR"])
        return (_full_or_demo(path) if _complete(path) else "missing"), path
    if _complete(LIVE_DIR):
        return _full_or_demo(LIVE_DIR), LIVE_DIR
    if _complete(SAMPLE_DIR):
        return "sample", SAMPLE_DIR
    return "missing", LIVE_DIR


@lru_cache(maxsize=1)
def source():
    """data_source() fixed for the life of the process, so /api/health reports what the API uses."""
    return data_source()


def _once(fn):
    """lru_cache(maxsize=1) that builds once even when many requests hit a cold cache together."""
    cached = lru_cache(maxsize=1)(fn)
    lock = threading.Lock()

    @wraps(fn)
    def wrapper():
        with lock:
            return cached()

    wrapper.cache_clear = cached.cache_clear
    return wrapper


@_once
def get_data():
    return load(source()[1])


def reset():
    """Forget the chosen source, the loaded data, the cached tiles and routes (tests)."""
    from . import routing  # imported here: routing imports this module

    for cached in (
        source,
        get_data,
        shadow_tile,
        _layers,
        buildings_tile,
        danger_tile,
        _tree_layer,
        trees_tile,
        _air_layer,
        air_tile,
        _green_layer,
        green_tile,
        green_all,
    ):
        cached.cache_clear()
    routing._cached_route.cache_clear()


def _tile_box(x, y):
    return shapely.box(
        x * TILE_LON, y * TILE_LAT, (x + 1) * TILE_LON, (y + 1) * TILE_LAT
    )


# Danger layer of the map: edges where the sensor bikes measured danger (as in the prototype).
DANGER_MIN = 0.5


@_once
def _layers():
    """Map layers in EPSG:4326: buildings grouped by the tile of their centre, danger lines."""
    data = get_data()
    src = data.sources
    # LoD2: each roof face extruded from the ground to its highest point; walls have no
    # area seen from above and ground faces no height, so both drop out
    flat = shapely.force_2d(src.faces)
    xyz, part = shapely.get_coordinates(src.faces, include_z=True, return_index=True)
    top = np.full(len(flat), -np.inf)
    np.maximum.at(top, part, xyz[:, 2])
    roof_h = top - src.ground_z
    roof = (shapely.area(flat) > 1) & (roof_h > 0.5)
    geoms = np.r_[flat[roof], src.blocks]
    height = np.r_[roof_h[roof], src.height]
    min_h = np.r_[np.zeros(roof.sum()), src.min_h]
    geoms = shapely.set_precision(geom_to_lonlat(geoms), 1e-6)
    keep = ~shapely.is_empty(geoms)
    centre = shapely.get_coordinates(shapely.centroid(geoms[keep]))
    tiles = pd.DataFrame(
        {
            "x": np.floor(centre[:, 0] / TILE_LON).astype(int),
            "y": np.floor(centre[:, 1] / TILE_LAT).astype(int),
            "geometry": shapely.to_geojson(geoms[keep]),
            "height": height[keep].round(1),
            "min_height": min_h[keep].round(1),
        }
    )
    e = data.bike.edges  # ATRAI measures bike lanes only
    danger = e.has_danger.to_numpy(bool) & (e.crit_danger.to_numpy(float) >= DANGER_MIN)
    lines = data.bike.lonlat[danger]
    return (
        {k: g for k, g in tiles.groupby(["x", "y"])},
        shapely.STRtree(lines),
        lines,
        e.crit_danger.to_numpy(float)[danger].round(2),
    )


def _collection(features):
    return '{"type":"FeatureCollection","features":[' + ",".join(features) + "]}"


def _feature(props, geometry):
    return (
        f'{{"type":"Feature","properties":{json.dumps(props)},"geometry":{geometry}}}'
    )


@lru_cache(maxsize=4096)
def buildings_tile(x, y):
    """GeoJSON FeatureCollection (text): the buildings whose centre lies in tile (x, y)."""
    tile = _layers()[0].get((x, y))
    if tile is None:
        return _collection([])
    return _collection(
        _feature({"height": h, "min_height": m}, g)
        for g, h, m in zip(tile.geometry, tile.height, tile.min_height)
    )


@lru_cache(maxsize=4096)
def danger_tile(x, y):
    """GeoJSON FeatureCollection (text): danger lines clipped to tile (x, y)."""
    _, tree, lines, crit = _layers()
    tile = _tile_box(x, y)
    hits = tree.query(tile, predicate="intersects")
    parts = shapely.intersection(lines[hits], tile)
    return _collection(
        _feature({"crit_danger": c}, shapely.to_geojson(p))
        for p, c in zip(parts, crit[hits])
        if shapely.length(p) > 0
    )


@_once
def _tree_layer():
    """Trees in EPSG:4326 as GeoJSON text, grouped by the tile they stand in."""
    src = get_data().sources
    points = shapely.set_precision(geom_to_lonlat(src.trees), 1e-6)
    keep = shapely.is_geometry(points) & ~shapely.is_empty(points)
    xy = shapely.get_coordinates(points[keep])
    trees = pd.DataFrame(
        {
            "x": np.floor(xy[:, 0] / TILE_LON).astype(int),
            "y": np.floor(xy[:, 1] / TILE_LAT).astype(int),
            "geometry": shapely.to_geojson(points[keep]),
            "crown_d": src.crown_d[keep].round(1),
            "height": src.tree_h[keep].round(1),
        }
    )
    return {k: g for k, g in trees.groupby(["x", "y"])}


@lru_cache(maxsize=4096)
def trees_tile(x, y):
    """GeoJSON FeatureCollection (text): the trees standing in tile (x, y), crown and height in m."""
    tile = _tree_layer().get((x, y))
    if tile is None:
        return _collection([])
    return _collection(
        _feature({"crown_d": c, "height": h}, g)
        for g, c, h in zip(tile.geometry, tile.crown_d, tile.height)
    )


@_once
def _air_layer():
    """Bike streets where the ATRAI sensor bikes measured fine dust, in EPSG:4326."""
    bike = get_data().bike
    e = bike.edges
    if "has_pm" not in e:  # live data exported before has_pm and pm25 existed
        e = e.assign(has_pm=False, pm25=np.nan)
    measured = e.has_pm.to_numpy(bool)
    lines = bike.lonlat[measured]
    return (
        shapely.STRtree(lines),
        lines,
        e.crit_pm.to_numpy(float)[measured].round(2),
        e.pm25.to_numpy(float)[measured].round(1),
    )


@lru_cache(maxsize=4096)
def air_tile(x, y):
    """GeoJSON FeatureCollection (text): measured streets clipped to tile (x, y), PM2.5 rank and µg/m³."""
    tree, lines, rank, pm25 = _air_layer()
    tile = _tile_box(x, y)
    hits = tree.query(tile, predicate="intersects")
    parts = shapely.intersection(lines[hits], tile)
    return _collection(
        _feature({"pm_rank": r, "pm25": v}, shapely.to_geojson(p))
        for p, r, v in zip(parts, rank[hits], pm25[hits])
        if shapely.length(p) > 0
    )


@_once
def _green_layer():
    """Green areas (OSM) in EPSG:4326 with their kind; empty for live data without green.parquet."""
    green = get_data().green
    if green is None:
        geoms, kinds = np.array([], dtype=object), np.array([], dtype=str)
    else:
        geoms, kinds = green
        geoms = shapely.make_valid(shapely.set_precision(geoms, 1e-6))
    return shapely.STRtree(geoms), geoms, kinds


def _polygons(geom):
    """The polygon parts of a clipped area (clipping along an edge can add lines or points)."""
    parts = shapely.get_parts(geom)
    polys = parts[shapely.get_type_id(parts) == 3]
    if len(polys) == 0:
        return None
    return polys[0] if len(polys) == 1 else shapely.multipolygons(polys)


@lru_cache(maxsize=4096)
def green_tile(x, y):
    """GeoJSON FeatureCollection (text): green areas clipped to tile (x, y), with their kind."""
    tree, geoms, kinds = _green_layer()
    tile = _tile_box(x, y)
    hits = tree.query(tile, predicate="intersects")
    parts = (_polygons(p) for p in shapely.intersection(geoms[hits], tile))
    return _collection(
        _feature({"kind": str(k)}, shapely.to_geojson(p))
        for p, k in zip(parts, kinds[hits])
        if p is not None
    )


GREEN_SIMPLIFY = (
    1e-5  # degrees, about 1 m: the whole city stays small enough for one request
)


@_once
def green_all():
    """GeoJSON FeatureCollection (text): all green areas and water of the city, with their kind."""
    _, geoms, kinds = _green_layer()
    simple = shapely.simplify(geoms, GREEN_SIMPLIFY, preserve_topology=True)
    return _collection(
        _feature({"kind": str(k)}, shapely.to_geojson(g))
        for g, k in zip(simple, kinds)
        if not g.is_empty
    )


@lru_cache(maxsize=2048)
def shadow_tile(x, y, when):
    """GeoJSON Feature (text) with the shadow inside one grid tile (EPSG:4326); geometry null if none.

    Text, not a dict: parsed coordinates take several times the memory in the cache.
    """
    elev, azim = sun_position(when)
    tile = _tile_box(x, y)
    area = geom_to_utm(shapely.segmentize(tile, TILE_LAT / 4))
    # the map also shows the trunks' shadows (one polygon, so overlaps never darken twice)
    union = shapely.simplify(
        shadow_union(get_data().sources, area, elev, azim, trunks=True), 0.3
    )
    geom = (
        "null"
        if union.is_empty
        else shapely.to_geojson(geom_to_lonlat(union).intersection(tile))
    )
    props = {"time": when, "elevation": round(elev, 2), "azimuth": round(azim, 2)}
    return _feature(props, geom)
