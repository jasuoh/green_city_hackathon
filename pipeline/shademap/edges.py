"""Load the walk/bike networks and create sample points per edge."""

import geopandas as gpd
import numpy as np
import osmnx as ox
import shapely

from . import config as C
from .heights import num


def load_graph(boundary_4326, network="walk"):
    """walk: usable in both directions (bidirectional); bike: one-way streets are respected."""
    G = ox.graph_from_xml(C.INTERIM / f"{network}.osm", bidirectional=(network == "walk"), retain_all=True)
    G = ox.truncate.truncate_graph_polygon(G, boundary_4326, truncate_by_edge=True)
    G = ox.truncate.largest_component(G, strongly=False)
    return ox.project_graph(G, to_crs=C.CRS)


def _first(v):
    return v[0] if isinstance(v, list) else v


def sample_lines(edges: gpd.GeoDataFrame, mode="walk"):
    """Sample lines per edge.

    walk: centre line and, for streets, offset left/right (maximum: pedestrians pick the shady side).
    bike: car-free ways at the centre; streets only on the right in the direction of travel, offset
          max(width/2 − 1 m, 1.5 m), otherwise 3 m (where cyclists ride; no side choice).

    Returns points, line_id per point, edge_row per line (edge index 0..n-1).
    """
    geoms = edges.geometry.to_numpy()
    hw = edges["highway"].map(_first).astype(str).to_numpy()
    width = edges["width"].map(lambda v: num(_first(v))) if "width" in edges else np.full(len(edges), np.nan)
    width = np.asarray(width, float)
    if mode == "bike":
        street = ~np.isin(hw, list(C.BIKE_CENTER_HIGHWAYS))
        off = np.where(width > 0, np.maximum(width / 2 - 1.0, 1.5), C.BIKE_DEFAULT_OFFSET)
        signs = (-1,)  # negative offset = right of the line direction (u -> v)
    else:
        street = ~np.isin(hw, list(C.FOOT_HIGHWAYS))
        off = np.where(width > 0, width / 2, C.STREET_DEFAULT_OFFSET)
        signs = (1, -1)

    si = np.flatnonzero(street)
    keep = np.ones(len(geoms), bool)
    if mode == "bike":
        keep[si] = False  # streets: only the right-hand line counts
    lines, edge_row = [geoms[keep]], [np.flatnonzero(keep)]
    for sign in signs:
        oc = shapely.offset_curve(geoms[si], sign * off[si], quad_segs=2, join_style="mitre", mitre_limit=2)
        ok = (shapely.get_type_id(oc) == 1) & (shapely.length(oc) > 0)  # clean LineStrings only
        lines.append(oc[ok])
        edge_row.append(si[ok])
        if mode == "bike" and (~ok).any():  # fallback: centre line
            lines.append(geoms[si[~ok]])
            edge_row.append(si[~ok])
    lines = np.concatenate(lines)
    edge_row = np.concatenate(edge_row)

    length = shapely.length(lines)
    n = np.maximum(np.ceil(length / C.SAMPLE_STEP).astype(int), 1) + 1
    line_id = np.repeat(np.arange(len(lines)), n)
    start = np.repeat(np.cumsum(n) - n, n)
    frac = (np.arange(n.sum()) - start) / np.repeat(n - 1, n)
    pts = shapely.line_interpolate_point(lines[line_id], frac, normalized=True)
    return pts, line_id, edge_row


def edge_shade(shaded, line_id, edge_row, n_edges):
    """Share of shaded points per line, then the maximum over centre/left/right per edge."""
    n_lines = len(edge_row)
    cnt = np.bincount(line_id, minlength=n_lines)
    hit = np.bincount(line_id, weights=shaded.astype(float), minlength=n_lines)
    frac = hit / np.maximum(cnt, 1)
    out = np.zeros(n_edges)
    np.maximum.at(out, edge_row, frac)
    return out
