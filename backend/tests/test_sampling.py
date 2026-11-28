import math

import pytest
from shapely.geometry import Point, shape

from app.sampling import MAX_POINTS, PolygonError, sample


def square(lng: float, lat: float, side_m: float) -> dict:
    d_lat = side_m / 111_320
    d_lng = side_m / (111_320 * math.cos(math.radians(lat)))
    ring = [[lng, lat], [lng + d_lng, lat], [lng + d_lng, lat + d_lat], [lng, lat + d_lat], [lng, lat]]
    return {"type": "Polygon", "coordinates": [ring]}


def test_area_of_100m_square():
    s = sample(square(0.62, 41.61, 100))
    assert s.area_m2 == pytest.approx(10_000, rel=0.01)


def test_points_are_inside_and_bounded():
    poly = square(0.62, 41.61, 100)
    s = sample(poly)
    geom = shape(poly)
    assert 4 <= len(s.points) <= MAX_POINTS
    assert all(geom.contains(Point(p)) for p in s.points)
    assert geom.contains(Point(s.centroid))


def test_large_plot_still_fits_one_batch():
    s = sample(square(0.62, 41.61, 1200))
    assert len(s.points) <= MAX_POINTS


def test_tiny_plot_falls_back_to_one_point():
    s = sample(square(0.62, 41.61, 6))
    assert len(s.points) == 1
    assert s.spacing_m >= 10


def test_l_shape_keeps_points_inside():
    lat, lng = 41.61, 0.62
    k = 1 / 111_320
    kx = 1 / (111_320 * math.cos(math.radians(lat)))
    ring = [(0, 0), (80, 0), (80, 20), (20, 20), (20, 80), (0, 80), (0, 0)]
    poly = {"type": "Polygon", "coordinates": [[[lng + x * kx, lat + y * k] for x, y in ring]]}
    s = sample(poly)
    geom = shape(poly)
    assert all(geom.contains(Point(p)) for p in s.points)
    assert geom.contains(Point(s.centroid))  # the plain centroid of an L lies outside it


def test_feature_wrapper_is_accepted():
    s = sample({"type": "Feature", "geometry": square(0.62, 41.61, 50), "properties": {}})
    assert s.area_m2 > 0


@pytest.mark.parametrize(
    "geom",
    [
        {"type": "Point", "coordinates": [0.62, 41.61]},
        {"type": "Polygon", "coordinates": [[[0.62, 41.61], [0.63, 41.61], [0.62, 41.61]]]},
        # bow tie: crosses itself
        {"type": "Polygon", "coordinates": [[[0, 0], [0.001, 0.001], [0.001, 0], [0, 0.001], [0, 0]]]},
    ],
)
def test_bad_polygons_raise(geom):
    with pytest.raises(PolygonError):
        sample(geom)


def test_huge_plot_rejected():
    with pytest.raises(PolygonError):
        sample(square(0.62, 41.61, 5000))
