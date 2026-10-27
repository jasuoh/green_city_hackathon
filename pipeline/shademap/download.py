"""Step 0: fetch raw data into $DATA_DIR (run on its own: python -m shademap.download).

Skips files that already exist; --force downloads again.
- OSM: Geofabrik extract Regierungsbezirk Stuttgart (~210 MB). Overpass was overloaded when
  tested (502/504); the PBF route is reproducible and works offline afterwards.
- Baumkataster Heilbronn (tree register), status 2026-01-01, EPSG:25832 (dl-de/by-2.0).
- City boundary via Nominatim (OSM relation 62751).
LoD2 tiles and ATRAI data are fetched on first use by lod2.py and atrai.py.
"""

import argparse
import urllib.request
import zipfile

from . import config as C

UA = {"User-Agent": "GreenCityHackathon-Heilbronn/0.1"}


FORCE = False


def _get(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0 and not FORCE:
        print(f"  exists: {dest.name}")
        return
    print(f"  fetching {url}")
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=600) as r, open(dest, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)


def boundary():
    """City boundary as GeoDataFrame in EPSG:25832 (cached)."""
    import geopandas as gpd
    import osmnx as ox

    path = C.INTERIM / "boundary.gpkg"
    if path.exists():
        return gpd.read_file(path)
    ox.settings.useragent = UA["User-Agent"]
    g = ox.geocode_to_gdf(C.BOUNDARY_OSM_ID, by_osmid=True)[["geometry"]].to_crs(C.CRS)
    path.parent.mkdir(parents=True, exist_ok=True)
    g.to_file(path)
    return g


def main():
    _get(C.GEOFABRIK_PBF, C.PBF_PATH)
    zpath = C.BKA_DIR / "bka2026.zip"
    _get(C.BAUMKATASTER_ZIP, zpath)
    if not C.BKA_SHP.exists():
        zipfile.ZipFile(zpath).extractall(C.BKA_DIR)
    b = boundary()
    print(f"  city boundary: {b.area.iloc[0] / 1e6:.1f} km²")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="download again even if files exist")
    FORCE = ap.parse_args().force
    main()
