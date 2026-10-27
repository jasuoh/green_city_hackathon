import numpy as np
import pandas as pd
import pyproj
import pytest
import shapely
from shapely.geometry import LineString, box

from app import shade

# A tiny network south-west of the Marktplatz (EPSG:25832), in the format of shademap.export_live:
#   A -> B   300 m straight, in full sun
#   A -> C -> D -> B   400 m detour, C -> D runs under a 10 m high building
X0, Y0 = 514000.0, 5443000.0
NODES = {1: (0, 0), 2: (300, 0), 3: (0, 50), 4: (300, 50)}
EDGES = [(1, 2), (1, 3), (3, 4), (4, 2)]
TO_LONLAT = pyproj.Transformer.from_crs(25832, 4326, always_xy=True)


def lonlat(node):
    x, y = NODES[node]
    return TO_LONLAT.transform(X0 + x, Y0 + y)


def _wkb(geoms):
    return shapely.to_wkb(np.asarray(geoms))


def write_bundle(path):
    lines = [
        LineString(
            [(X0 + NODES[u][0], Y0 + NODES[u][1]), (X0 + NODES[v][0], Y0 + NODES[v][1])]
        )
        for u, v in EDGES
    ]
    lengths = np.array([g.length for g in lines])
    pd.DataFrame(
        {
            "u": [u for u, _ in EDGES],
            "v": [v for _, v in EDGES],
            "length": lengths,
            "time_s": lengths / (15 / 3.6),
            "crit_danger": 0.0,
            "crit_pm": 0.0,
            "crit_rough": 0.0,
            "has_danger": False,
            "geometry": _wkb(lines),
            "lonlat": _wkb(
                shapely.transform(
                    np.array(lines),
                    lambda c: np.c_[TO_LONLAT.transform(c[:, 0], c[:, 1])],
                )
            ),
        }
    ).to_parquet(path / "bike_edges.parquet")
    pts, line = [], []
    for i, g in enumerate(lines):
        p = shapely.line_interpolate_point(
            g, np.linspace(0, 1, int(g.length / 2) + 1), normalized=True
        )
        pts.append(shapely.get_coordinates(p))
        line.append(np.full(len(p), i))
    xy = np.concatenate(pts)
    pd.DataFrame(
        {"x": xy[:, 0], "y": xy[:, 1], "line": np.concatenate(line)}
    ).to_parquet(path / "bike_points.parquet")
    pd.DataFrame({"edge": np.arange(len(lines))}).to_parquet(
        path / "bike_lines.parquet"
    )
    building = box(X0 - 10, Y0 + 40, X0 + 310, Y0 + 60)
    pd.DataFrame(
        {"geometry": _wkb([building]), "height": [10.0], "min_h": [0.0]}
    ).to_parquet(path / "blocks.parquet")
    pd.DataFrame(
        {
            "geometry": pd.Series([], dtype=object),
            "ground_z": pd.Series([], dtype=float),
        }
    ).to_parquet(path / "faces.parquet")
    pd.DataFrame(
        {
            "geometry": pd.Series([], dtype=object),
            "crown_d": pd.Series([], dtype=float),
            "height": pd.Series([], dtype=float),
        }
    ).to_parquet(path / "trees.parquet")


@pytest.fixture
def live_data(tmp_path, monkeypatch):
    write_bundle(tmp_path)
    monkeypatch.setenv("LIVE_DATA_DIR", str(tmp_path))
    shade.get_data.cache_clear()
    shade.shadow_tile.cache_clear()
    yield tmp_path
    shade.get_data.cache_clear()
    shade.shadow_tile.cache_clear()
