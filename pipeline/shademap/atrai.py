"""ATRAI data platform (sensor bikes, campaign Heilbronn): fetch, cache, map onto edges.

API (OGC API Features, readable without a token): https://api.atrai.bike/collections/<id>/items
  overtaking_distance_heilbronn  segments: mean overtaking distance (cm)
  danger_zones_heilbronn         points:   Risk Index Overtaking (0–1)
  bumpy_roads_heilbronn          segments: Normalized Roughness (0–100)
  speed_map_heilbronn            segments: mean bike speed (km/h)
  traffic_flow_heilbronn         segments: avg_traffic_flow (0–1)
  osem_bike_data                 raw points of all campaigns worldwide -> we keep Heilbronn;
                                 PM2.5 from it (readings with rel. humidity > 75 % dropped, as ATRAI does)
"""

import json
import urllib.request

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely

from . import config as C

API = "https://api.atrai.bike/collections/{c}/items?limit={n}&offset={o}"
DIR = C.RAW / "atrai"
SEGMENTS = {
    "overtaking": ("overtaking_distance_heilbronn", "Average Overtaking Distance cm"),
    "roughness": ("bumpy_roads_heilbronn", "Normalized Roughness"),
    "speed": ("speed_map_heilbronn", "avg_speed[km/h]"),
    "flow": ("traffic_flow_heilbronn", "avg_traffic_flow"),
}
HN_BBOX = (9.04, 49.08, 9.31, 49.22)


def _fetch(coll, page=10000, keep=None):
    feats, off = [], 0
    while True:
        req = urllib.request.Request(
            API.format(c=coll, n=page, o=off), headers={"User-Agent": "GreenCityHackathon-Heilbronn/0.1"}
        )
        with urllib.request.urlopen(req, timeout=180) as r:
            fs = json.load(r)["features"]
        feats += [f for f in fs if keep is None or keep(f)]
        off += page
        if len(fs) < page:
            return feats


def _to_gdf(feats):
    return gpd.GeoDataFrame.from_features(feats, crs=4326).to_crs(C.CRS)


def load():
    """All needed collections as GeoDataFrames (cached as GeoParquet in $DATA_DIR/atrai)."""
    DIR.mkdir(parents=True, exist_ok=True)
    out = {}
    for key, (coll, _) in SEGMENTS.items():
        p = DIR / f"{coll}.parquet"
        if not p.exists():
            _to_gdf(_fetch(coll)).to_parquet(p)
        out[key] = gpd.read_parquet(p)
    p = DIR / "danger_zones_heilbronn.parquet"
    if not p.exists():
        _to_gdf(_fetch("danger_zones_heilbronn")).to_parquet(p)
    out["danger"] = gpd.read_parquet(p)
    p = DIR / "osem_bike_data_heilbronn.parquet"
    if not p.exists():
        x0, y0, x1, y1 = HN_BBOX

        def hn(f):
            x, y = f["geometry"]["coordinates"][:2]
            return x0 <= x <= x1 and y0 <= y <= y1

        _to_gdf(_fetch("osem_bike_data", keep=hn)).to_parquet(p)
    out["raw"] = gpd.read_parquet(p)
    for k, v in out.items():
        print(f"  ATRAI {k}: {len(v)}")
    return out


# --- mapping onto edges -------------------------------------------------------------------


def _snap(edges, pts, max_dist):
    """Nearest edge per point (within max_dist), otherwise -1."""
    tree = shapely.STRtree(edges.geometry.values)
    pi, ei = tree.query_nearest(pts, max_distance=max_dist, all_matches=False)
    idx = np.full(len(pts), -1)
    idx[pi] = ei
    return idx


def _segments_to_edges(edges, seg, col, step=5.0, max_dist=8.0):
    """Transfer segment values via points every 5 m to the nearest edge; mean per edge."""
    seg = seg[seg[col].notna()]
    geoms = seg.geometry.values
    L = shapely.length(geoms)
    n = np.maximum(np.ceil(L / step).astype(int), 1) + 1
    gid = np.repeat(np.arange(len(geoms)), n)
    start = np.repeat(np.cumsum(n) - n, n)
    frac = (np.arange(n.sum()) - start) / np.repeat(n - 1, n)
    pts = shapely.line_interpolate_point(geoms[gid], frac, normalized=True)
    e = _snap(edges, pts, max_dist)
    ok = e >= 0
    df = pd.DataFrame({"e": e[ok], "v": seg[col].astype(float).to_numpy()[gid[ok]]})
    return df.groupby("e").v.mean()


def _points_to_edges(edges, pts, values, max_dist=15.0, agg="mean"):
    e = _snap(edges, pts.geometry.values, max_dist)
    ok = e >= 0
    df = pd.DataFrame({"e": e[ok], "v": np.asarray(values, float)[ok]}).dropna()
    g = df.groupby("e").v
    return g.agg(agg), g.size()


def attach(edges, data):
    """Attach raw values (atrai_*) and normalised criteria 0–1 (crit_*) to the edges.

    Normalisation (1 = bad). ATRAI's indices are relative by design (median Risk Index 0.86) and
    PM2.5 is low in absolute terms (median 3 µg/m³), so we use ranks within the measured edges:
      danger    mean of clip((150 − overtaking_cm) / 100, 0, 1)  [150 cm = legal minimum in built-up
                areas, ≤ 50 cm -> 1]  and the percentile rank of Risk Index Overtaking
      pm        percentile rank of the PM2.5 median (only edges with ≥ 3 readings)
      rough     clip(Normalized Roughness / 40, 0, 1)
    Speed is not a criterion; it enters as travel time (see bike.py).
    Edges without measurements get the median of the measured edges (neutral) and has_* = False.
    """
    e = edges.copy()
    n = len(e)

    def put(name, s):
        a = np.full(n, np.nan)
        a[s.index.to_numpy()] = s.to_numpy()
        e[name] = a

    for key, (_, col) in SEGMENTS.items():
        put(f"atrai_{key}", _segments_to_edges(e, data[key], col))
    risk, cnt = _points_to_edges(e, data["danger"], data["danger"]["Risk Index Overtaking"])
    put("atrai_danger_risk", risk)
    put("atrai_danger_n", cnt)
    raw = data["raw"]
    pm = pd.to_numeric(raw["Finedust PM2.5"], errors="coerce")
    hum = pd.to_numeric(raw["Rel. Humidity"], errors="coerce")
    pm = pm.where(~(hum > 75))
    pm = pm.where(pm.between(0, 500))
    m = pm.notna().to_numpy()
    pmv, pmn = _points_to_edges(e, raw[m], pm[m], max_dist=15.0, agg="median")
    put("atrai_pm25", pmv)
    put("atrai_pm25_n", pmn)

    d1 = np.clip((150 - e["atrai_overtaking"]) / 100, 0, 1)
    d2 = e["atrai_danger_risk"].rank(pct=True)
    danger = pd.concat([d1, d2], axis=1).mean(axis=1, skipna=True)
    pm = e["atrai_pm25"].where(e["atrai_pm25_n"] >= 3)
    crits = {
        "danger": danger,
        "pm": pm.rank(pct=True),
        "rough": np.clip(e["atrai_roughness"] / 40, 0, 1),
    }
    for k, v in crits.items():
        v = pd.Series(np.asarray(v, float), index=e.index)
        e[f"has_{k}"] = v.notna()
        e[f"crit_{k}"] = v.fillna(v.median()).round(3)
    e["has_speed"] = e["atrai_speed"].notna()
    return e
