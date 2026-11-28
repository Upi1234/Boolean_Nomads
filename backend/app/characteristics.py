"""Locatan measurements -> the per-characteristic results the frontend's analysis flow shows.

Mirrors the `Result` / `ResultLayer` shapes of frontend/src/data/analysis.ts, filled from real
measurements. Pure functions, no I/O.

Rules that hold here as everywhere (CLAUDE.md):
- every number in the text comes from a Measurement or a sample value; nothing is invented;
- missing data gives status "unknown", never "good";
- nothing says or implies that building is legally allowed.
"""

from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, field
from typing import Any, Callable, Literal

from shapely.geometry import Polygon, box, mapping, shape

from .measure import fmt_distance
from .models import (
    CharacteristicId,
    CharacteristicResult,
    LayerLabel,
    Measurement,
    ResultLayer,
    ResultStatus,
    Sample,
    Verdict,
)
from .rules import VERDICT_LABELS

Needs = Literal["samples", "centroid"]


@dataclass(frozen=True)
class CharacteristicInfo:
    id: CharacteristicId
    title: str
    description: str
    source: str
    needs: tuple[Needs, ...]


CHARACTERISTICS: list[CharacteristicInfo] = [
    CharacteristicInfo("terrain", "Terrain & slope", "How steep the land is and where",
                       "ICGC · 2 m terrain model", ("samples",)),
    CharacteristicInfo("elevation", "Elevation", "Height range across the plot",
                       "ICGC · 2 m terrain model", ("samples",)),
    CharacteristicInfo("flood", "Flood risk", "River flood zones, 10 to 500-year",
                       "MITECO · SNCZI and JRC flood maps", ("samples",)),
    CharacteristicInfo("electricity", "Electricity supply", "Nearest substation, high-voltage line, grid capacity",
                       "OpenStreetMap power data · CNMC", ("centroid",)),
    CharacteristicInfo("water", "Water & sewer", "Network on adjacent streets",
                       "Not in Locatan · ask the ajuntament", ()),
    CharacteristicInfo("road", "Road access", "Nearest main road and railway",
                       "OpenStreetMap", ("centroid",)),
    CharacteristicInfo("land", "Land cover", "What covers the land today (not the planning class)",
                       "ICGC · land cover map 2024", ("samples",)),
    CharacteristicInfo("protected", "Protected areas", "Natura 2000 sites in and near the plot",
                       "EEA · Natura 2000", ("samples", "centroid")),
]
INFO: dict[str, CharacteristicInfo] = {c.id: c for c in CHARACTERISTICS}

SLOPE_FILLS = {"flat": "#7CC49A", "gentle": "#E9D27A", "steep": "#EBA55E", "very-steep": "#D96B6B"}

# Thresholds per building intent. Defaults to be tuned by the team; never presented as rules of law.
# terrain: (median % slope for good, median % slope above which it is a red flag)
TERRAIN = {"house": (12, 30), "extension": (12, 30), "agricultural": (15, 35)}
# elevation: height difference across the plot in metres (good up to, red flag above)
ELEVATION = {"house": (10, 30), "extension": (5, 20), "agricultural": (15, 40)}
# electricity: straight-line distance to the nearest substation (good up to, red flag above), metres
ELECTRICITY = {"house": (2000, 10_000), "extension": (2000, 10_000), "agricultural": (3000, 15_000)}
# road: straight-line distance to the nearest motorway, trunk or primary road (good up to, red flag above), metres
ROAD = {"house": (1000, 5000), "extension": (1000, 5000), "agricultural": (2000, 10_000)}
FLOOD_NEAR_M = 200  # dry plot, but flooded ground this close: look at
NATURA_NEAR_M = 500


@dataclass
class Ctx:
    polygon: Polygon  # WGS84 (lng, lat)
    centroid: tuple[float, float]
    samples: list[Sample]
    spacing_m: float
    measurements: dict[str, Measurement]
    intent: str = "house"
    used: list[Measurement] = field(default_factory=list)

    def m(self, key: str) -> Measurement | None:
        """A measurement, remembered as cited when it holds a value."""
        meas = self.measurements.get(key)
        if meas is not None and meas not in self.used:
            self.used.append(meas)
        return meas

    def ok(self, key: str) -> Any:
        meas = self.m(key)
        return meas.value if meas is not None and meas.status == "ok" else None

    def sample_values(self, key: str) -> list[tuple[Sample, Any]]:
        return [(s, s.values.get(key)) for s in self.samples if s.values.get(key) is not None]


# ---------- helpers ----------


def _num(v: float, digits: int = 0) -> str:
    return f"{v:,.{digits}f}"


def _pct(deg: float) -> float:
    return math.tan(math.radians(deg)) * 100


def _slope_class(deg: float) -> str:
    p = _pct(deg)
    return "flat" if p < 8 else "gentle" if p < 15 else "steep" if p < 25 else "very-steep"


def _source_line(ms: list[Measurement]) -> str:
    """'Source: A · 2024; B · 2026-03', one entry per source name (first vintage seen)."""
    seen: dict[str, str] = {}
    for m in ms:
        if m.status != "ok" or not m.source:
            continue
        name = m.source.split(" (")[0]
        if name not in seen:
            seen[name] = f"{name} · {m.dataset_vintage[:10]}" if m.dataset_vintage else name
    parts = list(seen.values())[:3]
    return "Source: " + "; ".join(parts) if parts else "Source: no data returned for this plot"


def _cell(s: Sample, spacing: float, plot: Polygon) -> Polygon | None:
    d_lat = spacing / 2 / 111_320
    d_lng = spacing / 2 / (111_320 * math.cos(math.radians(s.lat)))
    c = box(s.lng - d_lng, s.lat - d_lat, s.lng + d_lng, s.lat + d_lat).intersection(plot)
    return None if c.is_empty else c


def _cells(ctx: Ctx, props_of: Callable[[Sample], dict[str, Any] | None]) -> dict[str, Any]:
    feats = []
    for s in ctx.samples:
        props = props_of(s)
        if props is None:
            continue
        geom = _cell(s, ctx.spacing_m, ctx.polygon)
        if geom is not None:
            feats.append({"type": "Feature", "geometry": mapping(geom), "properties": props})
    return {"type": "FeatureCollection", "features": feats}


def _unknown(cid: CharacteristicId, ctx: Ctx, caption: str, meaning: str, rows: list[tuple[str, str]]) -> CharacteristicResult:
    return CharacteristicResult(
        id=cid, status="unknown", summary="No data for this plot", metric="No data", metric_caption=caption,
        meaning=meaning, rows=rows, source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def _status_from(value: float, good_max: float, flag_above: float) -> ResultStatus:
    return "good" if value <= good_max else "flag" if value > flag_above else "look"


# ---------- one function per characteristic ----------


def terrain(ctx: Ctx) -> CharacteristicResult:
    ctx.m("slope_deg")
    aspect = ctx.ok("aspect_cardinal")
    vals = [v for _, v in ctx.sample_values("slope_deg") if isinstance(v, (int, float))]
    if not vals:
        return _unknown("terrain", ctx, "median slope across the plot",
                        "Locatan returned no slope for this plot.", [("Median slope", "No data")])
    pcts = [_pct(v) for v in vals]
    median, top = statistics.median(pcts), max(pcts)
    steep = sum(p > 25 for p in pcts)
    good_max, flag_above = TERRAIN.get(ctx.intent, TERRAIN["house"])
    status: ResultStatus = "flag" if median > flag_above else "good" if median <= good_max and steep == 0 else "look"
    meaning = {
        "good": "The plot is close to flat. Foundations and access should need no special earthworks.",
        "look": "Parts of the plot are sloped. Expect some earthworks, a retaining wall or a stepped foundation.",
        "flag": "The plot is steep across most of its area. Building needs major earthworks; check the cost early.",
    }[status]
    rows = [
        ("Median slope", f"{_num(median)}%"),
        ("Steepest point", f"{_num(top)}%"),
        ("Steeper than 25%", f"{steep} of {len(pcts)} sample points"),
    ]
    if aspect:
        rows.append(("Faces", str(aspect).replace("_", " ")))
    layer = ResultLayer(features=_cells(ctx, lambda s: (
        {"fill": SLOPE_FILLS[_slope_class(s.values["slope_deg"])], "fillOpacity": 0.7}
        if isinstance(s.values.get("slope_deg"), (int, float)) else None)))
    return CharacteristicResult(
        id="terrain", status=status, summary=f"Median {_num(median)}% · {steep} of {len(pcts)} points over 25%",
        metric=f"{_num(median)}%", metric_caption="median slope across the plot", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


def elevation(ctx: Ctx) -> CharacteristicResult:
    m = ctx.m("elevation_m")
    pts = [(s, v) for s, v in ctx.sample_values("elevation_m") if isinstance(v, (int, float))]
    if m is None or m.status != "ok" or not pts:
        return _unknown("elevation", ctx, "height difference across the plot",
                        "Locatan returned no elevation for this plot.", [("Height range", "No data")])
    low, high = min(pts, key=lambda p: p[1]), max(pts, key=lambda p: p[1])
    diff = high[1] - low[1]
    dg = 1 if diff < 10 else 0  # "146.2–146.9 m", not "146–146 m"
    good_max, flag_above = ELEVATION.get(ctx.intent, ELEVATION["house"])
    status = _status_from(diff, good_max, flag_above)
    meaning = {
        "good": "A small height difference. The building can sit on one level without large earthworks.",
        "look": "A moderate height difference. Plan the building along the slope to keep earthworks small.",
        "flag": "A large height difference across the plot. Expect terraces or a split-level design.",
    }[status]
    layer = ResultLayer(
        features={"type": "FeatureCollection", "features": []},
        labels=[LayerLabel(at=(low[0].lng, low[0].lat), text=f"{_num(low[1], dg)} m"),
                LayerLabel(at=(high[0].lng, high[0].lat), text=f"{_num(high[1], dg)} m")],
    )
    return CharacteristicResult(
        id="elevation", status=status,
        summary=f"{_num(low[1], dg)}–{_num(high[1], dg)} m · {_num(diff, dg)} m difference",
        metric=f"{_num(diff, dg)} m", metric_caption="height difference across the plot", meaning=meaning,
        rows=[("Lowest point", f"{_num(low[1], dg)} m"), ("Highest point", f"{_num(high[1], dg)} m"),
              ("Sample points", f"{len(pts)} of {len(ctx.samples)}")],
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


def flood(ctx: Ctx) -> CharacteristicResult:
    plain = ctx.m("within_floodplain_jrc")
    zone, d10, d100, d500 = (ctx.m(k) for k in ("flood_zone", "flood_depth_10y_m", "flood_depth_100y_m", "flood_depth_500y_m"))
    jrc100, near, water = (ctx.m(k) for k in ("flood_depth_100y_jrc_m", "flood_cell_distance_100y_jrc_m", "water_distance_m"))
    if plain is None or plain.status != "ok":
        return _unknown("flood", ctx, "of sample points in the river floodplain",
                        "The flood maps did not answer for this plot. Treat flood risk as unknown.",
                        [("River floodplain", "No data")])

    # A sample point is wet when either map floods it: the JRC 500-year floodplain or any MITECO zone.
    def is_wet(s: Sample) -> bool:
        return s.values.get("within_floodplain_jrc") is True or s.values.get("flood_zone") is not None

    measured = [s for s in ctx.samples
                if s.values.get("within_floodplain_jrc") is not None or s.values.get("flood_zone") is not None]
    wet = sum(is_wet(s) for s in ctx.samples)
    share = 100 * wet / len(measured) if measured else 0
    in_zone = zone is not None and zone.status == "ok"
    near_m = near.value if near is not None and near.status == "ok" else None

    def depth(m: Measurement | None) -> str:
        if m is None:
            return "No data"
        if m.status == "ok":
            return f"up to {m.value:.1f} m"
        return "Not flooded" if m.status == "absent" else "No data"

    if plain.value is True or in_zone:
        status: ResultStatus = "flag"
        summary = "Inside a mapped river flood zone"
        if d100 is not None and d100.status == "ok":
            summary += f" · 100-year depth up to {d100.value:.1f} m"
        meaning = ("Part of the plot floods in the official river flood maps. Expect a flood study and possible "
                   "restrictions on where and how to build; check with the ACA and the ajuntament.")
    elif near_m is not None and near_m <= FLOOD_NEAR_M:
        status = "look"
        summary = f"Dry in the maps, but flooded ground {fmt_distance(near_m)} away"
        meaning = ("The plot itself is outside the mapped flood zones, but flooded ground is very close. "
                   "The maps use 90 m cells at best: check the lowest corner of the plot on site.")
    else:
        status = "good"
        summary = "Outside the 10, 100 and 500-year river flood zones"
        meaning = ("The plot is outside the mapped river flood zones. These maps cover rivers only, "
                   "not heavy rain or small streams.")

    rows = [
        ("Flood zone (MITECO)", str(zone.value) if in_zone else ("Not in a mapped zone" if zone is not None and zone.status == "absent" else "No data")),
        ("10-year depth", depth(d10)),
        ("100-year depth", depth(d100)),
        ("500-year depth", depth(d500)),
        ("Nearest flooded ground (100-year)", fmt_distance(near_m) if near_m is not None
         else ("None within about 550 m" if near is not None and near.status == "absent" else "No data")),
    ]
    if water is not None and water.status == "ok":
        rows.append(("Nearest river or lake", fmt_distance(water.value)))
    if jrc100 is not None and jrc100.status == "ok":
        rows.append(("100-year depth (JRC, 90 m cells)", f"up to {jrc100.value:.1f} m"))

    layer = ResultLayer(
        features=_cells(ctx, lambda s: {"fill": "#3B82F6", "fillOpacity": 0.45, "stroke": "#2563EB", "width": 1}
                        if is_wet(s) else None),
        labels=[LayerLabel(at=ctx.centroid, text="Mapped river flood zone")] if wet else [],
    )
    return CharacteristicResult(
        id="flood", status=status, summary=summary, metric=f"{_num(share)}%",
        metric_caption="of sample points in a mapped river flood zone", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


def electricity(ctx: Ctx) -> CharacteristicResult:
    sub = ctx.ok("nearest_substation_distance_m")
    hv, kv = ctx.ok("nearest_hv_line_distance_m"), ctx.ok("nearest_hv_line_voltage_kv")
    cap, node, node_d = (ctx.ok(k) for k in ("grid_capacity_available_mw", "grid_capacity_substation_name",
                                              "grid_capacity_node_distance_m"))
    if sub is None:
        return _unknown("electricity", ctx, "to the nearest grid substation",
                        "Locatan returned no grid data for this plot.", [("Nearest substation", "No data")])
    good_max, flag_above = ELECTRICITY.get(ctx.intent, ELECTRICITY["house"])
    status = _status_from(sub, good_max, flag_above)
    rows = [("Nearest substation", fmt_distance(sub))]
    if hv is not None:
        rows.append(("Nearest high-voltage line", fmt_distance(hv) + (f" · {_num(kv)} kV" if kv else "")))
    if cap is not None:
        rows.append((f"Free demand capacity{f' at {node}' if node else ''}", f"{_num(cap, 1)} MW"))
    if node_d is not None:
        rows.append(("Distance to that grid node", fmt_distance(node_d)))
    meaning = ("Low-voltage lines are not in the open data, so the exact connection point is unknown. "
               "The distributor confirms capacity and the connection.")
    if status == "flag":
        meaning = "The grid is far from the plot. A new connection may be long and costly. " + meaning
    summary = f"Substation {fmt_distance(sub)}" + (f" · {_num(kv)} kV line {fmt_distance(hv)}" if hv and kv else "")
    return CharacteristicResult(
        id="electricity", status=status, summary=summary, metric=fmt_distance(sub),
        metric_caption="to the nearest grid substation, in a straight line", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def water(ctx: Ctx) -> CharacteristicResult:
    return CharacteristicResult(
        id="water", status="unknown", summary="No public network data", metric="No data",
        metric_caption="water and sewer networks are not in Locatan",
        meaning="Municipal water and sewer maps are not public. Ask the ajuntament or the water company "
                "whether the street has both networks.",
        rows=[("Water main", "No data · ask the ajuntament"), ("Sewer", "No data · ask the ajuntament")],
        source_line="Source: none. Municipal network maps are not open data", measurements=[],
    )


def road(ctx: Ctx) -> CharacteristicResult:
    d, name = ctx.ok("nearest_major_road_distance_m"), ctx.ok("nearest_major_road_name")
    rail, airport, airport_name = (ctx.ok(k) for k in ("nearest_rail_line_distance_m", "nearest_airport_distance_m",
                                                        "nearest_airport_name"))
    if d is None:
        return _unknown("road", ctx, "to the nearest main road", "Locatan returned no road data for this plot.",
                        [("Nearest main road", "No data")])
    good_max, flag_above = ROAD.get(ctx.intent, ROAD["house"])
    status = _status_from(d, good_max, flag_above)
    rows = [("Nearest main road", f"{name} · {fmt_distance(d)}" if name else fmt_distance(d))]
    if rail is not None:
        rows.append(("Nearest railway line", fmt_distance(rail)))
    if airport is not None:
        rows.append(("Nearest airport", f"{airport_name} · {fmt_distance(airport)}" if airport_name else fmt_distance(airport)))
    return CharacteristicResult(
        id="road", status=status, summary=f"{name + ' · ' if name else ''}{fmt_distance(d)}", metric=fmt_distance(d),
        metric_caption="to the nearest motorway, trunk or primary road, in a straight line",
        meaning="Distances are straight lines to the mapped road. The street on the plot edge, its surface and "
                "gradient are not measured: check them on site.",
        rows=rows, source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def land(ctx: Ctx) -> CharacteristicResult:
    cover, use = ctx.m("land_cover_class"), ctx.m("land_use_class")
    if cover is None or cover.status != "ok":
        return _unknown("land", ctx, "land cover today", "Locatan returned no land cover for this plot.",
                        [("Land cover", "No data")])

    def words(m: Measurement | None) -> str:
        if m is None or m.status != "ok":
            return "No data"
        dist = m.aggregate.distinct if m.aggregate and m.aggregate.distinct else {str(m.value): 1}
        n = sum(dist.values())
        return ", ".join(f"{k.replace('_', ' ')}" + (f" ({v} of {n} points)" if len(dist) > 1 else "") for k, v in dist.items())

    main = str(cover.value).replace("_", " ")
    return CharacteristicResult(
        # Land cover says what is on the ground, not what the plan allows: the planning class stays unknown.
        id="land", status="unknown", summary=f"{main[:1].upper() + main[1:]} today · planning class not available",
        metric=main[:1].upper() + main[1:], metric_caption="land cover today, not the planning class",
        meaning="This is what covers the land now, from aerial mapping. The planning class (urban, buildable or "
                "rural) is not available from Locatan for this area: check it at the ajuntament.",
        rows=[("Land cover", words(cover)), ("Land use", words(use)), ("Planning class", "No data · ask the ajuntament")],
        source_line=_source_line(ctx.used), measurements=list(ctx.used),
        layer=ResultLayer(features={"type": "FeatureCollection", "features": []},
                          labels=[LayerLabel(at=ctx.centroid, text=main[:1].upper() + main[1:])]),
    )


def protected(ctx: Ctx) -> CharacteristicResult:
    inside = ctx.m("intersects_natura2000")
    dist, name, kind = (ctx.ok(k) for k in ("nearest_natura2000_distance_m", "nearest_natura2000_site_name",
                                             "nearest_natura2000_site_type"))
    if inside is None or inside.status != "ok":
        return _unknown("protected", ctx, "of sample points inside Natura 2000",
                        "The protected-area data did not answer for this plot.", [("Natura 2000", "No data")])
    flags = [v for _, v in ctx.sample_values("intersects_natura2000")]
    hit = sum(v is True for v in flags)
    share = 100 * hit / len(flags) if flags else 0
    if inside.value is True:
        status: ResultStatus = "flag"
        summary = "Inside a Natura 2000 site" + (f" · {name}" if name else "")
        meaning = "Part of the plot lies in a Natura 2000 site. Works there need an environmental assessment and may be restricted."
    elif dist is not None and dist <= NATURA_NEAR_M:
        status, summary = "look", f"Natura 2000 site {fmt_distance(dist)} away"
        meaning = "A Natura 2000 site is close. Works near its edge may need an environmental report."
    else:
        status = "good"
        summary = "Outside Natura 2000" + (f" · nearest {fmt_distance(dist)}" if dist is not None else "")
        meaning = "No Natura 2000 site covers the plot. Nationally protected areas are checked separately."
    rows = [("Natura 2000", "Inside" if inside.value else "Outside")]
    if dist is not None:
        site = f"{name} · " if name else ""
        rows.append(("Nearest site", f"{site}{fmt_distance(dist)}"))
    if kind:
        rows.append(("Site type", {"spa": "Birds (SPA)", "sci": "Habitats (SCI)", "sac": "Habitats (SAC)"}.get(str(kind), str(kind))))
    layer = ResultLayer(features=_cells(ctx, lambda s: {"fill": "#D64545", "fillOpacity": 0.25, "stroke": "#D64545",
                                                        "width": 1.5, "dashed": True}
                                        if s.values.get("intersects_natura2000") is True else None))
    return CharacteristicResult(
        id="protected", status=status, summary=summary, metric=f"{_num(share)}%",
        metric_caption="of sample points inside Natura 2000", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


BUILDERS: dict[str, Callable[[Ctx], CharacteristicResult]] = {
    "terrain": terrain, "elevation": elevation, "flood": flood, "electricity": electricity,
    "water": water, "road": road, "land": land, "protected": protected,
}


def build(cid: str, *, polygon: dict, centroid: tuple[float, float], samples: list[Sample], spacing_m: float,
          measurements: dict[str, Measurement], intent: str) -> CharacteristicResult:
    ctx = Ctx(polygon=shape(polygon), centroid=centroid, samples=samples, spacing_m=spacing_m,
              measurements=measurements, intent=intent)
    return BUILDERS[cid](ctx)


def verdict(results: list[CharacteristicResult]) -> Verdict:
    """Fixed verdict wording (CLAUDE.md rule 4) for a set of characteristic results."""
    count = {s: sum(r.status == s for r in results) for s in ("good", "look", "flag", "unknown")}
    parts = [f"{count['good']} good", f"{count['look']} to look at",
             f"{count['flag']} red flag{'' if count['flag'] == 1 else 's'}"]
    if count["unknown"]:
        parts.append(f"{count['unknown']} no data")
    if not results or count["unknown"] == len(results):
        level = "not_enough_data"
    elif count["flag"]:
        level = "dealbreaker_failed"
    elif count["look"] or count["unknown"]:
        level = "look_at"
    else:
        level = "all_met"
    return Verdict(level=level, label=VERDICT_LABELS[level], summary=" · ".join(parts))
