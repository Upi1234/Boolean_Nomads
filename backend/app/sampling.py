"""Polygon -> sample points. Pure functions, no I/O.

Coordinates are WGS84 (lng, lat). Distances use a local equirectangular projection around the
polygon, which is accurate to well under 1% at plot scale (a few hectares).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from shapely.geometry import Point, Polygon, shape
from shapely.validation import explain_validity

M_PER_DEG_LAT = 111_320.0
TARGET_POINTS = 16
MAX_POINTS = 24  # one Locatan batch call holds 25 locations
MIN_SPACING_M = 10.0  # finer than this repeats the same 20 m slope window
MAX_AREA_M2 = 2_000_000.0  # 200 ha; larger is not a building plot


class PolygonError(ValueError):
    pass


@dataclass(frozen=True)
class Sampling:
    points: list[tuple[float, float]]  # (lng, lat)
    spacing_m: float
    centroid: tuple[float, float]  # (lng, lat), guaranteed inside the polygon
    area_m2: float


def _to_local(poly: Polygon) -> tuple[Polygon, float, float, float]:
    lng0, lat0 = poly.centroid.x, poly.centroid.y
    m_lng = M_PER_DEG_LAT * math.cos(math.radians(lat0))
    local = Polygon(
        [((x - lng0) * m_lng, (y - lat0) * M_PER_DEG_LAT) for x, y in poly.exterior.coords],
        [[((x - lng0) * m_lng, (y - lat0) * M_PER_DEG_LAT) for x, y in r.coords] for r in poly.interiors],
    )
    return local, lng0, lat0, m_lng


def parse_polygon(geojson: dict) -> Polygon:
    """GeoJSON Polygon geometry (or a Feature holding one) -> valid shapely Polygon."""
    if geojson.get("type") == "Feature":
        geojson = geojson.get("geometry") or {}
    if geojson.get("type") != "Polygon":
        raise PolygonError("The plot must be a GeoJSON Polygon.")
    try:
        poly = shape(geojson)
    except Exception as e:  # malformed coordinates
        raise PolygonError(f"Invalid polygon coordinates: {e}") from e
    if poly.is_empty or len(poly.exterior.coords) < 4:
        raise PolygonError("The plot needs at least three corners.")
    if not poly.is_valid:
        raise PolygonError(f"The plot outline crosses itself ({explain_validity(poly)}).")
    for x, y in poly.exterior.coords:
        if not (-180 <= x <= 180 and -90 <= y <= 90):
            raise PolygonError("Coordinates must be longitude, latitude in degrees.")
    return poly


def area_m2(poly: Polygon) -> float:
    return _to_local(poly)[0].area


def sample(geojson: dict, target: int = TARGET_POINTS, max_points: int = MAX_POINTS) -> Sampling:
    """Regular grid of points inside the polygon, about `target` of them, never more than `max_points`.

    Small or thin plots that catch no grid point fall back to the centroid alone.
    """
    poly = parse_polygon(geojson)
    local, lng0, lat0, m_lng = _to_local(poly)
    area = local.area
    if area <= 0:
        raise PolygonError("The plot has no area.")
    if area > MAX_AREA_M2:
        raise PolygonError(f"The plot is {area / 10_000:.0f} ha; the limit is {MAX_AREA_M2 / 10_000:.0f} ha.")

    inside = local.representative_point()
    centroid = (round(lng0 + inside.x / m_lng, 7), round(lat0 + inside.y / M_PER_DEG_LAT, 7))

    spacing = max(MIN_SPACING_M, math.sqrt(area / target))
    pts = _grid(local, spacing)
    while len(pts) > max_points:  # irregular shapes can catch more points than area / spacing^2
        spacing *= 1.1
        pts = _grid(local, spacing)
    if not pts:
        pts = [(inside.x, inside.y)]

    points = [(round(lng0 + x / m_lng, 7), round(lat0 + y / M_PER_DEG_LAT, 7)) for x, y in pts]
    return Sampling(points=points, spacing_m=round(spacing, 1), centroid=centroid, area_m2=round(area, 1))


def _grid(local: Polygon, spacing: float) -> list[tuple[float, float]]:
    """Centres of square cells of side `spacing`, laid over the bounding box and kept when inside.

    Each point stands for its cell, so the map can colour cells by the sampled value.
    """
    minx, miny, maxx, maxy = local.bounds
    # The tolerance stops 100 m / 24.9998 m from becoming 5 cells, which shifts the grid onto the edges.
    nx = max(1, math.ceil((maxx - minx) / spacing - 0.01))
    ny = max(1, math.ceil((maxy - miny) / spacing - 0.01))
    # Centre the cell grid on the bounding box.
    x0 = minx + ((maxx - minx) - nx * spacing) / 2 + spacing / 2
    y0 = miny + ((maxy - miny) - ny * spacing) / 2 + spacing / 2
    inner = local.buffer(-0.5)  # keep points clear of the outline, so rounding cannot push them out
    out = []
    for i in range(nx):
        for j in range(ny):
            x, y = x0 + i * spacing, y0 + j * spacing
            if inner.contains(Point(x, y)):
                out.append((x, y))
    return out
