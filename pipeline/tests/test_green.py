import pytest
import shapely
from shapely.geometry import box

from shademap import green

# Near Heilbronn; offsets in metres become degrees with these factors.
LON0, LAT0 = 9.22, 49.14
M_LON, M_LAT = 1 / 72_900, 1 / 111_200


@pytest.mark.parametrize(
    "tags,kind",
    [
        ({"leisure": "park"}, "park"),
        ({"landuse": "grass"}, "meadow"),
        ({"natural": "wood"}, "wood"),
        ({"landuse": "allotments"}, "garden"),
        ({"natural": "water", "water": "river"}, "water"),
        ({"waterway": "riverbank"}, "water"),
        ({"landuse": "reservoir"}, "water"),
        ({"landuse": "basin"}, "water"),
        ({"waterway": "river"}, None),  # a centre line, not an area
        ({"landuse": "residential"}, None),
    ],
)
def test_kind_of(tags, kind):
    assert green.kind_of(tags) == kind


def test_first_kind_wins():
    assert green.kind_of({"leisure": "park", "landuse": "grass"}) == "park"
    assert green.kind_of({"natural": "water", "leisure": "park"}) == "water"


def write_osm(path, ways, relations=()):
    """ways: {id: (ring in metres, tags)}; relations: [(id, [(way id, role)], tags)]."""
    nodes, way_xml, nid = [], [], 0
    for wid, (ring, tags) in ways.items():
        refs = []
        for x, y in ring:
            nid += 1
            nodes.append(f'<node id="{nid}" version="1" lat="{LAT0 + y * M_LAT}" lon="{LON0 + x * M_LON}"/>')
            refs.append(nid)
        refs.append(refs[0])  # closed ring
        nd = "".join(f'<nd ref="{r}"/>' for r in refs)
        tg = "".join(f'<tag k="{k}" v="{v}"/>' for k, v in tags.items())
        way_xml.append(f'<way id="{wid}" version="1">{nd}{tg}</way>')
    rel_xml = []
    for rid, members, tags in relations:
        mb = "".join(f'<member type="way" ref="{w}" role="{r}"/>' for w, r in members)
        tg = "".join(f'<tag k="{k}" v="{v}"/>' for k, v in {"type": "multipolygon", **tags}.items())
        rel_xml.append(f'<relation id="{rid}" version="1">{mb}{tg}</relation>')
    path.write_text(f'<osm version="0.6">{"".join(nodes + way_xml + rel_xml)}</osm>')
    return path


def square(x, y, size):
    return [(x, y), (x + size, y), (x + size, y + size), (x, y + size)]


@pytest.fixture
def result(tmp_path):
    osm = write_osm(
        tmp_path / "green.osm",
        {
            1: (square(0, 0, 50), {"leisure": "park"}),
            2: (square(100, 0, 100), {}),  # outer ring of the relation
            3: (square(130, 30, 40), {}),  # inner ring: a pond
            4: (square(300, 0, 3), {"landuse": "meadow"}),  # 9 m²
            5: ([(400, 0), (450, 50), (450, 0), (400, 50)], {"natural": "wood"}),  # bow-tie
            6: (square(500, 0, 40), {"landuse": "allotments"}),
            7: (square(600, 0, 40), {"landuse": "residential"}),
            8: (square(700, 0, 40), {"waterway": "riverbank"}),
        },
        [(10, [(2, "outer"), (3, "inner")], {"leisure": "park"})],
    )
    boundary = box(0, 0, 1e6, 1e7)  # all of the test area, in EPSG:25832
    return green.areas(osm, boundary)


def test_multipolygon_keeps_holes(result):
    big = result[result.geometry.area > 5000]
    assert len(big) == 1 and big.kind.iloc[0] == "park"
    polys = shapely.get_parts(big.geometry.values)
    assert any(len(p.interiors) == 1 for p in polys)
    assert big.geometry.area.iloc[0] == pytest.approx(100 * 100 - 40 * 40, rel=0.02)


def test_small_and_invalid_areas(result):
    assert result.crs == "EPSG:25832"
    assert list(result.columns) == ["kind", "geometry"]
    assert set(result.kind) >= {"park", "garden", "water"}
    assert set(result.kind) <= {"park", "meadow", "wood", "garden", "water"}
    assert "meadow" not in set(result.kind)  # the 9 m² meadow is dropped
    assert (result.geometry.area >= green.MIN_AREA).all()
    assert result.geometry.is_valid.all()
    assert result.geometry.geom_type.isin(["Polygon", "MultiPolygon"]).all()


def test_clipped_to_boundary(tmp_path):
    osm = write_osm(tmp_path / "g.osm", {1: (square(0, 0, 100), {"natural": "wood"})})
    full = green.areas(osm, box(0, 0, 1e6, 1e7)).geometry.iloc[0]
    x0, y0, x1, y1 = full.bounds
    half = green.areas(osm, box(x0, y0, (x0 + x1) / 2, y1))
    assert half.geometry.area.iloc[0] == pytest.approx(full.area / 2, rel=0.02)
