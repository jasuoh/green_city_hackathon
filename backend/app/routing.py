"""Fastest and cool & safe bike or walking route with shade computed for the route area at the requested time.

Cost (docs/decisions/0001-data-contract.md):
    cost = time_s × (1 + w_heat·heat + w_danger·crit_danger + w_pm·crit_pm + w_rough·crit_rough)
    heat = 1 − shade in summer, shade in winter (look for sun)
    in rain: heat = 1 − cover, the shade with the sun straight overhead (tree crowns, passages)
Walking has no ATRAI data, so only heat counts (crit_* = 0).
"""

import heapq
import json
import os
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
import shapely

from .shade import Graph, LiveData, geom_to_lonlat, get_data, sun_position, to_utm

MAX_SNAP = 300.0  # m from the nearest network node
MIN_MARGIN = 400.0  # m around start and destination; the route may not leave this box
MARGIN_SHARE = 0.3  # of the straight-line distance, for longer trips
# answers kept, so the time slider can revisit a time instantly (~0.2 MB each); the Render
# free plan sets fewer (render.yaml)
ROUTE_CACHE_SIZE = int(os.environ.get("ROUTE_CACHE_SIZE", "512"))
RAIN_ELEV = (
    89.9  # degrees: a sun at the zenith, whose shadow is the cover straight overhead
)


class RoutingError(ValueError):
    pass


class NoConnection(RoutingError):
    pass


@dataclass
class Weights:
    heat: float = 1.0
    danger: float = 1.5
    pm: float = 0.5
    rough: float = 0.5


def snap(g: Graph, lon, lat):
    p = shapely.Point(to_utm(lon, lat))
    i = int(g.node_tree.nearest(p))
    if p.distance(shapely.Point(g.node_xy[i])) > MAX_SNAP:
        raise RoutingError(
            f"({lon:.5f}, {lat:.5f}) is more than {MAX_SNAP:.0f} m from the {g.name} network"
        )
    return int(g.nodes[i]), p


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


def summary(g: Graph, path, shade_of):
    e = g.edges.iloc[path]
    length = e.length.to_numpy()
    shade = np.array([shade_of[i] for i in path])
    total = float(length.sum()) or 1.0

    def measured(x):  # no danger data for walking
        return round(float(x), 3) if g.measured else None

    features = [
        {
            "type": "Feature",
            "properties": {"shade": round(float(s), 3), "danger": measured(d)},
            "geometry": json.loads(shapely.to_geojson(g.lonlat[i])),
        }
        for i, s, d in zip(path, shade, e.crit_danger)
    ]
    return {
        "geojson": {"type": "FeatureCollection", "features": features},
        "length_m": round(float(length.sum()), 1),
        "time_s": round(float(e.time_s.sum()), 1),
        "shade": round(float((shade * length).sum() / total), 3),
        "danger": measured((e.crit_danger.to_numpy() * length).sum() / total),
        "measured_share": measured(length[e.has_danger.to_numpy(bool)].sum() / total),
    }


def route(
    data: LiveData,
    frm,
    to,
    when,
    season="summer",
    w: Weights | None = None,
    mode="bike",
    rain=False,
):
    w = w or Weights()
    g = data.graph(mode)
    s, ps = snap(g, *frm)
    t, pt = snap(g, *to)
    margin = max(MIN_MARGIN, MARGIN_SHARE * ps.distance(pt))
    area = shapely.box(*shapely.MultiPoint([ps, pt]).bounds).buffer(
        margin, join_style="mitre"
    )
    elev, azim = sun_position(when)
    # in rain the "shade" is the cover overhead: the shadow of a sun at the zenith
    sel, shade = g.shade(
        data.sources, area, *((RAIN_ELEV, 180.0) if rain else (elev, azim))
    )
    e = g.edges.iloc[sel]
    heat = shade if season == "winter" and not rain else 1.0 - shade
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
        raise NoConnection(f"no {mode} connection between start and destination")
    shade_of = dict(zip(sel.tolist(), shade))
    return {
        "time": when,
        "mode": mode,
        "season": season,
        "rain": rain,
        "sun": {"elevation": round(elev, 2), "azimuth": round(azim, 2)},
        "area": json.loads(shapely.to_geojson(geom_to_lonlat(area))),
        "fastest": summary(g, fastest, shade_of),
        "cool_safe": summary(g, cool, shade_of),
    }


@lru_cache(maxsize=ROUTE_CACHE_SIZE)
def _cached_route(frm, to, when, season, mode, weights, rain):
    return route(get_data(), frm, to, when, season, Weights(*weights), mode, rain)


def cached_route(
    frm, to, when, season="summer", w: Weights | None = None, mode="bike", rain=False
):
    """route() on the loaded data, remembered per request; errors are not cached.

    Coordinates are rounded to 6 decimals (about 0.1 m) for the cache key and the computation.
    shade.reset() clears the cache, since new data changes every route.
    """
    w = w or Weights()
    return _cached_route(
        (round(frm[0], 6), round(frm[1], 6)),
        (round(to[0], 6), round(to[1], 6)),
        when,
        season,
        mode,
        (w.heat, w.danger, w.pm, w.rough),
        rain,
    )
