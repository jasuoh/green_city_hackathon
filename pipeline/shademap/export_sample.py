"""Small committed samples for tests, frontend and backend work:  python -m shademap.export_sample

Clips about 600 m × 600 m around Marktplatz/Kiliansplatz from data/processed and writes WGS84
GeoJSON to data/sample/ (each file must stay under 1 MB).
"""

import json

import geopandas as gpd
import pandas as pd
import pyogrio

from . import config as C
from .export_web import ATTRIBUTION
from .maps import center_box

MAX_BYTES = 1_000_000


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
    box = center_box(half)
    bounds = tuple(box.bounds)
    for net, f in (("walk", "edges_shade.gpkg"), ("bike", "edges_bike.gpkg")):
        e = gpd.read_file(out / f, bbox=bounds)
        e = e[e.intersects(box)].round({"length": 1})
        _write(e, f"edges_{net}_sample.geojson")
    b = gpd.read_file(out / "buildings_heights.gpkg", bbox=bounds)
    b = b[b.intersects(box)][["height", "height_source", "geometry"]].round(1)
    _write(b, "buildings_sample.geojson")
    t = gpd.read_file(out / "trees.gpkg", bbox=bounds)
    _write(t[t.within(box)][["source", "crown_d", "height", "geometry"]].round(1), "trees_sample.geojson")
    s = gpd.read_file(out / "shadows.gpkg", layer="shadow_15", bbox=bounds).clip(box)
    _write(s, "shadow_15_sample.geojson")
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


if __name__ == "__main__":
    main()
