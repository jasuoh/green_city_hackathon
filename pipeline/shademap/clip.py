"""A box of the live bundle (shademap.export_live):  python -m shademap.clip demo SRC DST

Used for the committed sample (shademap.export_sample) and for the demo area of the Render deploy
(Dockerfile, DATA_AREA=demo): the free plan has 512 MB RAM, the whole city needs about 1.8 GB.
Only numpy, pandas, shapely and pyproj, so the backend's environment can run it.
"""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pyproj
import shapely

# Shadow sources up to this far outside the box still shade it (30 m building, sun at 17°: ~100 m).
SHADOW_MARGIN = 100.0
NETWORKS = ("bike", "walk")
# export_live writes them in this order
LIVE_FILES = ("faces", "blocks", "trees") + tuple(f"{n}_{p}" for n in NETWORKS for p in ("edges", "points", "lines"))

# Demo area (lon/lat west, south, east, north): Marktplatz, experimenta, Harmonie and 42 Heilbronn
# (backend/app/places.json) with about 150 m around them, so a route can leave the straight line.
DEMO_BBOX = (9.2125, 49.1400, 9.2260, 49.1530)
# backend/app/shade.py reports a bundle with this file as "demo"
DEMO_MARKER = "demo.json"


def _hits(df, area):
    return shapely.intersects(shapely.from_wkb(df.geometry.to_numpy()), area)


def require_live(src):
    missing = [n for n in LIVE_FILES if not (src / f"{n}.parquet").exists()]
    if missing:
        raise SystemExit(f"{src} lacks {', '.join(missing)}: run `python -m shademap.export_live` first")


def clip_live(src, dst, box, margin=SHADOW_MARGIN):
    """The live bundle of `src` reduced to the edges in `box` and the shadow sources near it."""
    require_live(src)
    dst.mkdir(parents=True, exist_ok=True)
    near = box.buffer(margin)
    for name in ("faces", "blocks", "trees"):
        df = pd.read_parquet(src / f"{name}.parquet")
        df[_hits(df, near)].to_parquet(dst / f"{name}.parquet", index=False)
    for net in NETWORKS:
        _clip_network(src, dst, box, net)
    if (src / "green.parquet").exists():  # optional: live bundles from before green areas lack it
        _clip_green(src, dst, box)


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


def demo_box(bbox=DEMO_BBOX):
    """`bbox` (lon/lat) as a box in EPSG:25832, the CRS of the live bundle."""
    to_utm = pyproj.Transformer.from_crs(4326, 25832, always_xy=True)
    xs, ys = to_utm.transform([bbox[0], bbox[2], bbox[0], bbox[2]], [bbox[1], bbox[1], bbox[3], bbox[3]])
    return shapely.box(min(xs), min(ys), max(xs), max(ys))


def demo(src, dst, bbox=DEMO_BBOX):
    """The demo area of `src` in `dst`, marked so the backend reports "demo"."""
    clip_live(Path(src), Path(dst), demo_box(bbox))
    (Path(dst) / DEMO_MARKER).write_text(json.dumps({"bbox_wgs84": list(bbox)}) + "\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("area", choices=["demo"])
    parser.add_argument("src", type=Path)
    parser.add_argument("dst", type=Path)
    args = parser.parse_args(argv)
    demo(args.src, args.dst)
    for f in sorted(args.dst.iterdir()):
        print(f"  {f.name}: {f.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
