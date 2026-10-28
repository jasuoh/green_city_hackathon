"""Central configuration of the shade pipeline (all assumptions in one place)."""

import os
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DATA = REPO / "data"
# Raw downloads: $DATA_DIR (shared across worktrees, see docs/workflow.md#data), default data/raw
_data_dir = Path(os.environ.get("DATA_DIR") or DATA / "raw")
RAW = _data_dir if _data_dir.is_absolute() else REPO / _data_dir
INTERIM = DATA / "interim"  # caches (clipped OSM, parsed LoD2), git-ignored
OUT = DATA / "processed"  # GeoPackage / GraphML results, git-ignored
WEB = DATA / "web"  # GeoJSON for the frontend, git-ignored
SAMPLE = DATA / "sample"  # small committed samples (< 1 MB each)

CRS = "EPSG:25832"
TZ = "Europe/Berlin"

# Study area: Stadtkreis Heilbronn (OSM relation 62751, admin_level 6)
BOUNDARY_OSM_ID = "R62751"
MARKTPLATZ_LONLAT = (9.2186, 49.1427)
HBF_LONLAT = (9.2067, 49.1428)

# Sources
GEOFABRIK_PBF = "https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez-latest.osm.pbf"
BAUMKATASTER_ZIP = "https://opendata.heilbronn.de/sites/default/files/SHAPE_BKA_HN20260101_EPSG25832.zip"
PBF_PATH = RAW / "osm" / "stuttgart-regbez-latest.osm.pbf"
BKA_DIR = RAW / "baumkataster"
BKA_SHP = BKA_DIR / "SHN_Baumkataster_open_UTM32N_EPSG25832.shp"

# Sun position
REF_DATE = "2026-07-15"
HOURS = list(range(8, 21))  # 08..20 local time (CEST)
MIN_SUN_ELEV = 3.0  # degrees; below this everything counts as shade

# Building heights (OSM fallback)
LEVEL_HEIGHT = 3.0
DEFAULT_ROOF = 1.5
DEFAULT_HEIGHT_BY_TYPE = {
    "garage": 3.0,
    "garages": 3.0,
    "house": 7.0,
    "detached": 7.0,
    "semidetached_house": 7.0,
    "residential": 12.0,
    "apartments": 12.0,
    "commercial": 10.0,
    "retail": 10.0,
}
DEFAULT_HEIGHT = 8.0

# Trees
TREE_DEDUP_DIST = 3.0  # m; an OSM tree is added only if no register tree is closer
OSM_TREE_DEFAULT_CROWN = 6.0  # m crown diameter when OSM has none
TREE_ROW_SPACING = 8.0  # m; tree rows are split into single trees
KATASTER_STD_CROWN = 2.0  # placeholder crown of non-city trees (see register readme)

# Edges
SAMPLE_STEP = 2.0  # m
STREET_DEFAULT_OFFSET = 5.0  # m, when width is missing
FOOT_HIGHWAYS = {"footway", "path", "pedestrian", "steps"}
BIKE_CENTER_HIGHWAYS = {"cycleway", "path", "track", "pedestrian", "footway", "bridleway"}
BIKE_DEFAULT_OFFSET = 3.0  # m right of the centre line when width is missing
NETWORKS = ("walk", "bike")

# Walking
WALK_SPEED = 5.0  # km/h, for walking times on request (export_live)
DEMO_HOUR = 15
SHADE_FACTOR = 2.0
MAX_DETOUR = 0.25
