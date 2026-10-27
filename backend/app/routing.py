"""Fastest and cool & safe bike route with shade computed for the route area at the requested time.

Cost (docs/decisions/0001-data-contract.md):
    cost = time_s × (1 + w_heat·heat + w_danger·crit_danger + w_pm·crit_pm + w_rough·crit_rough)
    heat = 1 − shade in summer, shade in winter (look for sun)
"""

import heapq
import json
from dataclasses import dataclass

import numpy as np
import shapely

from .shade import LiveData, geom_to_lonlat, sun_position, to_utm

MAX_SNAP = 300.0  # m from the nearest network node
MIN_MARGIN = 400.0  # m around start and destination; the route may not leave this box
MARGIN_SHARE = 0.3  # of the straight-line distance, for longer trips


class RoutingError(ValueError):
    pass


@dataclass
class Weights:
    heat: float = 1.0
    danger: float = 1.5
    pm: float = 0.5
    rough: float = 0.5


def snap(data: LiveData, lon, lat):
    p = shapely.Point(to_utm(lon, lat))
    i = int(data.node_tree.nearest(p))
    if p.distance(shapely.Point(data.node_xy[i])) > MAX_SNAP:
        raise RoutingError(
            f"({lon:.5f}, {lat:.5f}) is more than {MAX_SNAP:.0f} m from the bike network"
        )
    return int(data.nodes[i]), p


def dijkstra(sel, u, v, cost, s, t):
    """Shortest path from node s to node t over the edges `sel` (indices); list of edge indices or None."""
    adj = {}
    for k, (a, b, c) in enumerate(zip(u, v, cost)):
        adj.setdefault(a, []).append((b, c, sel[k]))
    dist, prev, heap = {s: 0.0}, {}, [(0.0, s)]
    while heap:
        d, n = heapq.heappop(heap)
        if n == t:
            break
        if d > dist[n]:
            continue
        for m, c, e in adj.get(n, ()):
            nd = d + c
            if nd < dist.get(m, np.inf):
                dist[m], prev[m] = nd, (n, e)
                heapq.heappush(heap, (nd, m))
    if t not in dist:
        return None
    path, n = [], t
    while n != s:
        n, e = prev[n]
        path.append(e)
    return path[::-1]


def summary(data: LiveData, path, shade_of):
    e = data.edges.iloc[path]
    length = e.length.to_numpy()
    shade = np.array([shade_of[i] for i in path])
    total = float(length.sum()) or 1.0
    features = [
        {
            "type": "Feature",
            "properties": {"shade": round(float(s), 3), "danger": round(float(d), 3)},
            "geometry": json.loads(shapely.to_geojson(data.lonlat[i])),
        }
        for i, s, d in zip(path, shade, e.crit_danger)
    ]
    return {
        "geojson": {"type": "FeatureCollection", "features": features},
        "length_m": round(float(length.sum()), 1),
        "time_s": round(float(e.time_s.sum()), 1),
        "shade": round(float((shade * length).sum() / total), 3),
        "danger": round(float((e.crit_danger.to_numpy() * length).sum() / total), 3),
        "measured_share": round(
            float(length[e.has_danger.to_numpy(bool)].sum() / total), 3
        ),
    }


def route(data: LiveData, frm, to, when, season="summer", w: Weights | None = None):
    w = w or Weights()
    s, ps = snap(data, *frm)
    t, pt = snap(data, *to)
    margin = max(MIN_MARGIN, MARGIN_SHARE * ps.distance(pt))
    area = shapely.box(*shapely.MultiPoint([ps, pt]).bounds).buffer(
        margin, join_style="mitre"
    )
    elev, azim = sun_position(when)
    sel, shade = data.bike.shade(data.sources, area, elev, azim)
    e = data.edges.iloc[sel]
    heat = shade if season == "winter" else 1.0 - shade
    crit = (
        w.danger * e.crit_danger.to_numpy()
        + w.pm * e.crit_pm.to_numpy()
        + w.rough * e.crit_rough.to_numpy()
    )
    time_s = e.time_s.to_numpy()
    u, v = e.u.to_numpy(), e.v.to_numpy()
    fastest = dijkstra(sel, u, v, time_s, s, t)
    cool = dijkstra(sel, u, v, time_s * (1 + w.heat * heat + crit), s, t)
    if fastest is None or cool is None:
        raise RoutingError("no bike connection between start and destination")
    shade_of = dict(zip(sel.tolist(), shade))
    return {
        "time": when,
        "season": season,
        "sun": {"elevation": round(elev, 2), "azimuth": round(azim, 2)},
        "area": json.loads(shapely.to_geojson(geom_to_lonlat(area))),
        "fastest": summary(data, fastest, shade_of),
        "cool_safe": summary(data, cool, shade_of),
    }
