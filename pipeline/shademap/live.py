"""Shade for any date and time, computed on request for one area (used by the backend).

The pipeline precomputes shade for the whole city on one reference day. Here the same shadow
geometry (shadows.py) is evaluated only for the edges of one area, for any sun position, in
about a second for a few square kilometres. Inputs: shademap.export_live.

Only numpy, pandas, pvlib and shapely are needed, so the backend can import this module.
"""

from dataclasses import dataclass, field

import numpy as np
import pandas as pd
import pvlib
import shapely

from . import config as C
from .shadows import (
    building_shadow_pieces,
    edge_shade,
    face_shadow_pieces,
    tree_shadow_pieces,
    trunk_shadow_pieces,
)

MAX_REACH = 1500.0  # m; longest shadow considered (low sun), keeps the source query bounded


def sun_position(when, lonlat=C.MARKTPLATZ_LONLAT):
    """(elevation, azimuth) in degrees; `when` is local time (Europe/Berlin) unless it has a zone."""
    ts = pd.Timestamp(when)
    if ts.tzinfo is None:
        ts = ts.tz_localize(C.TZ)
    sp = pvlib.solarposition.get_solarposition(pd.DatetimeIndex([ts]), lonlat[1], lonlat[0])
    return float(sp["apparent_elevation"].iloc[0]), float(sp["azimuth"].iloc[0])


@dataclass
class Sources:
    """Everything that casts a shadow, EPSG:25832."""

    faces: np.ndarray  # LoD2 faces, 3D polygons
    ground_z: np.ndarray  # ground height of the building of each face
    blocks: np.ndarray  # buildings without LoD2: footprints
    height: np.ndarray
    min_h: np.ndarray
    trees: np.ndarray  # points
    crown_d: np.ndarray
    tree_h: np.ndarray
    _trees: tuple = field(init=False, repr=False)

    def __post_init__(self):
        self._trees = tuple(shapely.STRtree(g) for g in (self.faces, self.blocks, self.trees))
        tops = [self.height, self.tree_h]
        if len(self.faces):
            xyz, i = shapely.get_coordinates(self.faces, include_z=True, return_index=True)
            tops.append(xyz[:, 2] - self.ground_z[i])
        self.max_h = max([float(np.max(t)) for t in tops if len(t)] + [0.0])

    def pieces(self, area, elev, azim, trunks=False):
        """Shadow pieces of every object whose shadow can reach `area`; `trunks` adds the trees'
        trunks (drawn on the map only, see trunk_shadow_pieces)."""
        reach = min(self.max_h / np.tan(np.radians(elev)), MAX_REACH)
        f, b, t = (tree.query(area.buffer(reach)) for tree in self._trees)
        out = []
        if len(f):
            out.append(face_shadow_pieces(self.faces[f], self.ground_z[f], elev, azim))
        if len(b):
            out.append(building_shadow_pieces(self.blocks[b], self.height[b], self.min_h[b], elev, azim)[0])
        if len(t):
            out.append(tree_shadow_pieces(self.trees[t], self.crown_d[t], self.tree_h[t], elev, azim))
            if trunks:
                out.append(trunk_shadow_pieces(self.trees[t], self.crown_d[t], self.tree_h[t], elev, azim))
        return np.concatenate(out) if out else np.array([], dtype=object)


@dataclass
class Network:
    """Edges with their sample points (see edges.sample_lines), EPSG:25832."""

    geoms: np.ndarray  # edge lines
    pts: np.ndarray  # sample points
    line_id: np.ndarray  # sample line of each point
    edge_row: np.ndarray  # edge of each sample line
    _tree: shapely.STRtree = field(init=False, repr=False)

    def __post_init__(self):
        self._tree = shapely.STRtree(self.geoms)

    def shade(self, sources, area, elev, azim):
        """Edges that intersect `area` and their shade 0..1 (as shade_HH in the pipeline)."""
        sel = np.sort(self._tree.query(area, predicate="intersects"))
        if elev < C.MIN_SUN_ELEV or not len(sel):
            return sel, np.ones(len(sel))
        lines = np.flatnonzero(np.isin(self.edge_row, sel))
        mask = np.isin(self.line_id, lines)
        pts = self.pts[mask]
        pieces = sources.pieces(shapely.box(*shapely.total_bounds(self.geoms[sel])), elev, azim)
        shaded = np.zeros(len(pts), bool)
        if len(pieces):
            shaded[shapely.STRtree(pieces).query(pts, predicate="intersects")[0]] = True
        line_new = np.searchsorted(lines, self.line_id[mask])
        edge_new = np.searchsorted(sel, self.edge_row[lines])
        return sel, edge_shade(shaded, line_new, edge_new, len(sel))


def shadow_union(sources, area, elev, azim, trunks=False):
    """Shadow polygon(s) inside `area`; the whole area at night. `trunks`: see Sources.pieces."""
    if elev < C.MIN_SUN_ELEV:
        return area
    pieces = sources.pieces(area, elev, azim, trunks)
    if not len(pieces):
        return shapely.Polygon()
    hit = shapely.STRtree(pieces).query(area, predicate="intersects")
    return shapely.intersection(shapely.union_all(pieces[hit]), area)
