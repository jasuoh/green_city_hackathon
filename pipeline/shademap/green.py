"""Green areas and water for the map (parks, meadows, woods, gardens, rivers, lakes) from the OSM extract.

Kinds and tags, the first match wins (an area tagged leisure=park and landuse=grass is a park):
  water   natural=water, waterway=riverbank, landuse=reservoir, landuse=basin
  park    leisure=park, leisure=garden, landuse=recreation_ground
  meadow  landuse=grass, landuse=meadow, landuse=village_green, natural=grassland
  wood    landuse=forest, natural=wood
  garden  landuse=allotments, landuse=cemetery
osmium assembles closed ways and multipolygon relations (holes stay holes); broken rings are skipped.
Areas are made valid, clipped to the city boundary and dropped below MIN_AREA.
"""

import geopandas as gpd
import osmium
import shapely

from . import config as C

KINDS = (
    # first, so a pond inside a park stays water; the river's centre line (waterway=river) is no area
    ("water", (("natural", "water"), ("waterway", "riverbank"), ("landuse", "reservoir"), ("landuse", "basin"))),
    ("park", (("leisure", "park"), ("leisure", "garden"), ("landuse", "recreation_ground"))),
    ("meadow", (("landuse", "grass"), ("landuse", "meadow"), ("landuse", "village_green"), ("natural", "grassland"))),
    ("wood", (("landuse", "forest"), ("natural", "wood"))),
    ("garden", (("landuse", "allotments"), ("landuse", "cemetery"))),
)
MIN_AREA = 200.0  # m²


def kind_of(tags):
    for kind, pairs in KINDS:
        if any(tags.get(k) == v for k, v in pairs):
            return kind
    return None


def _polygonal(g):
    """Only the (multi)polygon parts of g (make_valid and clipping can leave lines or points)."""
    if g.geom_type in ("Polygon", "MultiPolygon"):
        return g
    parts = [p for p in shapely.get_parts(g) if p.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.union_all(parts) if parts else None


def areas(pbf, boundary):
    """Green areas and water inside boundary (EPSG:25832) as GeoDataFrame with kind, geometry in EPSG:25832."""
    wkb = osmium.geom.WKBFactory()
    kinds, geoms = [], []
    fp = osmium.FileProcessor(str(pbf)).with_areas(osmium.filter.KeyFilter("leisure", "landuse", "natural", "waterway"))
    for o in fp:
        if not o.is_area():
            continue
        kind = kind_of(o.tags)
        if kind is None:
            continue
        try:
            geoms.append(wkb.create_multipolygon(o))
        except RuntimeError:  # rings osmium could not close
            continue
        kinds.append(kind)
    g = gpd.GeoDataFrame({"kind": kinds}, geometry=gpd.GeoSeries.from_wkb(geoms, crs=4326)).to_crs(C.CRS)
    g = g[g.intersects(shapely.box(*boundary.bounds))]
    geom = shapely.intersection(shapely.make_valid(g.geometry.values), boundary)
    g = g.set_geometry([_polygonal(x) for x in geom], crs=C.CRS)
    g = g[g.geometry.area >= MIN_AREA]  # also drops None (area NaN) and empty geometries
    return g[["kind", "geometry"]].reset_index(drop=True)
