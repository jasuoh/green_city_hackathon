"""Small committed samples for tests, frontend and backend work:  python -m shademap.export_sample

Clips about 600 m × 600 m around Marktplatz/Kiliansplatz from data/processed and writes WGS84
GeoJSON plus a small prototype graph to data/sample/ (each file must stay under 1 MB), and the
same box of the live bundle (shademap.export_live) to data/sample/live/. The backend and the
prototype fall back to these files when the full data is missing.
"""

import json

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio
import shapely

from . import config as C
from .export_mvp import build_graph, write_graph
from .export_web import ATTRIBUTION
from .maps import center_box

MAX_BYTES = 1_000_000
# Shadow sources up to this far outside the box still shade it (30 m building, sun at 17°: ~100 m).
SHADOW_MARGIN = 100.0


def _hits(df, area):
    return shapely.intersects(shapely.from_wkb(df.geometry.to_numpy()), area)


NETWORKS = ("bike", "walk")
# export_live writes them in this order
LIVE_FILES = ("faces", "blocks", "trees") + tuple(f"{n}_{p}" for n in NETWORKS for p in ("edges", "points", "lines"))


def _require_live(src):
    missing = [n for n in LIVE_FILES if not (src / f"{n}.parquet").exists()]
    if missing:
        raise SystemExit(f"{src} lacks {', '.join(missing)}: run `python -m shademap.export_live` first")


def clip_live(src, dst, box, margin=SHADOW_MARGIN):
    """The live bundle of `src` reduced to the edges in `box` and the shadow sources near it."""
    _require_live(src)
    dst.mkdir(parents=True, exist_ok=True)
    near = box.buffer(margin)
    for name in ("faces", "blocks", "trees"):
        df = pd.read_parquet(src / f"{name}.parquet")
        df[_hits(df, near)].to_parquet(dst / f"{name}.parquet", index=False)
    for net in NETWORKS:
        _clip_network(src, dst, box, net)
    if (src / "green.parquet").exists():  # optional: live bundles from before green areas lack it
        _clip_green(src, dst, box)
    for f in sorted(dst.glob("*.parquet")):
        size = f.stat().st_size
        print(f"  data/sample/live/{f.name}: {size / 1e3:.0f} kB")
        if size > MAX_BYTES:
            raise SystemExit(f"{f} is larger than 1 MB; shrink the sample box")


def _clip_network(src, dst, box, net):
    """Edges of one network in `box`, with their sample lines and points renumbered."""
    edges = pd.read_parquet(src / f"{net}_edges.parquet")
    keep = np.flatnonzero(_hits(edges, box))
    edge_new = np.full(len(edges), -1)
    edge_new[keep] = np.arange(len(keep))
    lines = pd.read_parquet(src / f"{net}_lines.parquet")
    kept_lines = np.flatnonzero(edge_new[lines.edge.to_numpy()] >= 0)
    line_new = np.full(len(lines), -1)
    line_new[kept_lines] = np.arange(len(kept_lines))
    points = pd.read_parquet(src / f"{net}_points.parquet")
    points = points[line_new[points.line.to_numpy()] >= 0].copy()
    points["line"] = line_new[points.line.to_numpy()].astype(np.int32)
    edges.iloc[keep].to_parquet(dst / f"{net}_edges.parquet", index=False)
    pd.DataFrame({"edge": edge_new[lines.edge.to_numpy()[kept_lines]].astype(np.int32)}).to_parquet(
        dst / f"{net}_lines.parquet", index=False
    )
    points.to_parquet(dst / f"{net}_points.parquet", index=False)


def _clip_green(src, dst, box):
    """Green areas cut to `box` (a wood can be far larger than the sample)."""
    g = pd.read_parquet(src / "green.parquet")
    geom = shapely.intersection(shapely.from_wkb(g.geometry.to_numpy()), box)
    keep = shapely.area(geom) > 0
    pd.DataFrame({"geometry": shapely.to_wkb(geom[keep]), "kind": g.kind.to_numpy()[keep]}).to_parquet(
        dst / "green.parquet", index=False
    )


def _write(gdf, name):
    path = C.SAMPLE / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)
    pyogrio.write_dataframe(
        gdf.to_crs(4326), path, driver="GeoJSON", layer_options={"COORDINATE_PRECISION": 6, "RFC7946": "YES"}
    )
    size = path.stat().st_size
    print(f"  data/sample/{name}: {size / 1e3:.0f} kB")
    if size > MAX_BYTES:
        raise SystemExit(f"{path} is larger than 1 MB; shrink the sample box")


def main(out=C.OUT, half=300):
    _require_live(out / "live")  # before any sample file is rewritten
    box = center_box(half)
    bounds = tuple(box.bounds)
    for net, f in (("walk", "edges_shade.gpkg"), ("bike", "edges_bike.gpkg")):
        e = gpd.read_file(out / f, bbox=bounds)
        e = e[e.intersects(box)].round({"length": 1})
        _write(e, f"edges_{net}_sample.geojson")
        if net == "bike":
            graph = write_graph(build_graph(e), C.SAMPLE / "bike_graph_sample.json")
            if graph.stat().st_size > MAX_BYTES:
                raise SystemExit(f"{graph} is larger than 1 MB; shrink the sample box")
    b = gpd.read_file(out / "buildings_heights.gpkg", bbox=bounds)
    b = b[b.intersects(box)][["height", "height_source", "geometry"]].round(1)
    _write(b, "buildings_sample.geojson")
    t = gpd.read_file(out / "trees.gpkg", bbox=bounds)
    _write(t[t.within(box)][["source", "crown_d", "height", "geometry"]].round(1), "trees_sample.geojson")
    for h in C.HOURS:
        s = gpd.read_file(out / "shadows.gpkg", layer=f"shadow_{h:02d}", bbox=bounds).clip(box)
        _write(s, f"shadows/shadow_{h:02d}_sample.geojson")
    meta = {
        "reference_date": C.REF_DATE,
        "hours": C.HOURS,
        "timezone": C.TZ,
        "sun": pd.read_csv(out / "sun_positions.csv").round(2).to_dict("records"),
        "sample_bbox_wgs84": list(gpd.GeoSeries([box], crs=C.CRS).to_crs(4326).total_bounds.round(6)),
        "attribution": ATTRIBUTION,
    }
    (C.SAMPLE / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n")
    print("  data/sample/meta.json")
    clip_live(out / "live", C.SAMPLE / "live", box)


if __name__ == "__main__":
    main()
