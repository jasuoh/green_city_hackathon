"""Shadow geometry (vector, flat ground).

Building as a prism from min_h to h: shadow = Minkowski sum of the footprint with the
segment [d(min_h), d(h)], d(z) = z / tan(sun elevation) away from the sun azimuth. Built as
the union of the (shifted) footprint, its shifted copy and the convex hull of every ring
edge with its shifted copy (= parallelograms). Courtyards (interior rings) are included,
so the result is exact.
"""

import numpy as np
import pandas as pd
import pvlib
import shapely

from . import config as C


def sun_positions(date=C.REF_DATE, hours=C.HOURS, lonlat=C.MARKTPLATZ_LONLAT):
    times = pd.DatetimeIndex([pd.Timestamp(f"{date} {h:02d}:00", tz=C.TZ) for h in hours])
    sp = pvlib.solarposition.get_solarposition(times, lonlat[1], lonlat[0])
    return pd.DataFrame(
        {"hour": hours, "elevation": sp["apparent_elevation"].to_numpy(), "azimuth": sp["azimuth"].to_numpy()}
    )


def shadow_vector(elev_deg, azim_deg):
    """Shift per metre of height (dx, dy), pointing away from the sun."""
    k = 1.0 / np.tan(np.radians(elev_deg))
    a = np.radians(azim_deg)
    return -np.sin(a) * k, -np.cos(a) * k


def building_shadow_pieces(geoms, h, min_h, elev, azim):
    """All pieces (polygons) of the building shadows; their union is the shadow.

    geoms: array of (multi)polygons, h/min_h: arrays in m.
    Returns (pieces, owner); owner = index of the building for each piece.
    """
    ux, uy = shadow_vector(elev, azim)
    geoms = np.asarray(geoms)
    h = np.asarray(h, float)
    min_h = np.asarray(min_h, float)

    # rings with their building
    parts, part_idx = shapely.get_parts(geoms, return_index=True)
    rings, ring_idx = shapely.get_rings(parts, return_index=True)
    owner_ring = part_idx[ring_idx]
    xy, ci = shapely.get_coordinates(rings, return_index=True)
    # edges: consecutive points of the same ring
    same = ci[:-1] == ci[1:]
    p1, p2 = xy[:-1][same], xy[1:][same]
    own = owner_ring[ci[:-1][same]]
    d0 = np.c_[ux * min_h[own], uy * min_h[own]]
    d1 = np.c_[ux * h[own], uy * h[own]]
    a, b, c, d = p1 + d0, p2 + d0, p2 + d1, p1 + d1
    cross = np.abs((b[:, 0] - a[:, 0]) * (d[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (d[:, 0] - a[:, 0]))
    ok = cross > 1e-6
    quads = shapely.polygons(np.stack([a, b, c, d, a], axis=1)[ok])

    hi = _translate(geoms, ux * h, uy * h)
    lo = _translate(geoms, ux * min_h, uy * min_h)
    pieces = np.concatenate([lo, hi, quads])
    owner = np.concatenate([np.arange(len(geoms)), np.arange(len(geoms)), own[ok]])
    return pieces, owner


def _translate(geoms, dx, dy):
    """Vectorised translation with an individual (dx, dy) per geometry."""
    _, idx = shapely.get_coordinates(geoms, return_index=True)
    off = np.c_[np.broadcast_to(dx, len(geoms))[idx], np.broadcast_to(dy, len(geoms))[idx]]
    return shapely.transform(geoms, lambda c: c + off)


def tree_shadow_pieces(points, crown_d, height, elev, azim):
    """Crown as a circle (radius crown/2), shifted by crown-centre height (0.7·H) / tan(elevation)."""
    ux, uy = shadow_vector(elev, azim)
    hc = 0.7 * np.asarray(height, float)
    centers = _translate(np.asarray(points), ux * hc, uy * hc)
    return shapely.buffer(centers, np.asarray(crown_d, float) / 2.0, quad_segs=4)


# Trunk width / crown diameter of the map's 3D tree model (frontend/public/models/tree.fbx)
TRUNK_SHARE = 0.19


def trunk_shadow_pieces(points, crown_d, height, elev, azim):
    """Drawn on the map only (routing has the crowns): the trunk's shadow, from the tree away from
    the sun to the centre of the crown's shadow (merged with it), as wide as the 3D model's trunk;
    none where the crown's shadow covers it."""
    ux, uy = shadow_vector(elev, azim)
    k = np.hypot(ux, uy)
    crown_d = np.asarray(crown_d, float)
    length = 0.7 * np.asarray(height, float) * k
    keep = length > crown_d / 2.0
    if not keep.any():
        return np.array([], dtype=object)
    xy = shapely.get_coordinates(np.asarray(points)[keep])
    dx, dy = ux / k, uy / k  # unit vector away from the sun
    along = length[keep, None] * np.array([dx, dy])
    across = (TRUNK_SHARE * crown_d[keep] / 2.0)[:, None] * np.array([dy, -dx])
    rings = np.stack([xy + across, xy + along + across, xy + along - across, xy - across], axis=1)
    return shapely.polygons(rings)


def face_shadow_pieces(faces3d, ground_z, elev, azim):
    """LoD2: project every 3D face along the sun rays onto z = ground_z of its building.

    The shadow of a closed solid is the union of these projections. Roofs thus cast their
    real shape (gable roof -> shorter shadow at the eaves than at the ridge).
    """
    ux, uy = shadow_vector(elev, azim)
    faces3d = np.asarray(faces3d)
    _, idx = shapely.get_coordinates(faces3d, include_z=True, return_index=True)
    gz = np.asarray(ground_z, float)[idx]

    def proj(c):
        dz = np.clip(c[:, 2] - gz, 0, None)
        return np.c_[c[:, 0] + ux * dz, c[:, 1] + uy * dz, np.zeros(len(c))]

    p = shapely.force_2d(shapely.transform(faces3d, proj, include_z=True))
    p = p[shapely.area(p) > 1e-4]  # faces parallel to the sun rays collapse to lines
    bad = ~shapely.is_valid(p)
    if bad.any():
        p[bad] = shapely.make_valid(p[bad])
    return p


def edge_shade(shaded, line_id, edge_row, n_edges):
    """Share of shaded points per line, then the maximum over centre/left/right per edge."""
    n_lines = len(edge_row)
    cnt = np.bincount(line_id, minlength=n_lines)
    hit = np.bincount(line_id, weights=shaded.astype(float), minlength=n_lines)
    frac = hit / np.maximum(cnt, 1)
    out = np.zeros(n_edges)
    np.maximum.at(out, edge_row, frac)
    return out
