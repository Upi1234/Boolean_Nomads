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

from . import criteria as crit
from .criteria import Resolved
from .measure import fmt_distance
from .models import (
    DEFAULT_DEALBREAKERS,
    CharacteristicId,
    CharacteristicResult,
    Charts,
    DistanceChart,
    DistanceItem,
    ElevationChart,
    LayerLabel,
    Measurement,
    ResultLayer,
    ResultStatus,
    Sample,
    SlopeChart,
    SlopeClass,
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
    analysing_hint: str  # generating card: what is being read (frontend `analysingHint`)
    default_selected: bool = True  # pre-ticked in the configure step (frontend `defaultSelected`)


CHARACTERISTICS: list[CharacteristicInfo] = [
    CharacteristicInfo("terrain", "Terrain & slope", "How steep the land is and where",
                       "ICGC · 2 m terrain model", ("samples",), "Slope model"),
    CharacteristicInfo("elevation", "Elevation", "Height range across the plot",
                       "ICGC · 2 m terrain model", ("samples",), "Height range"),
    CharacteristicInfo("flood", "Flood risk", "River flood zones, 10 to 500-year",
                       "MITECO · SNCZI and JRC flood maps", ("samples",), "Flood zones"),
    CharacteristicInfo("electricity", "Electricity supply", "Nearest substation, high-voltage line, grid capacity",
                       "OpenStreetMap power data · CNMC", ("centroid",), "Nearest substation"),
    CharacteristicInfo("water", "Water & sewer", "Network on adjacent streets",
                       "Not in Locatan · ask the town hall", (), "Network on adjacent streets", default_selected=False),
    # "Main": it measures motorways, trunk and primary roads, not the street at the plot edge
    # (local streets are not available to this Locatan key).
    CharacteristicInfo("road", "Main road access", "Nearest main road and railway",
                       "OpenStreetMap", ("centroid",), "Nearest main road"),
    CharacteristicInfo("land", "Land cover", "What covers the land today (not the planning class)",
                       "ICGC · land cover map 2024", ("samples",), "Land cover map", default_selected=False),
    CharacteristicInfo("protected", "Protected areas", "Natura 2000 sites in and near the plot",
                       "EEA · Natura 2000", ("samples", "centroid"), "Natura 2000", default_selected=False),
]
INFO: dict[str, CharacteristicInfo] = {c.id: c for c in CHARACTERISTICS}

# The centre-point fields the cards read: one Locatan call (the full report's 53 would take two).
# Fixed, not per selection, so the cache key is the same whatever the team ticks.
CARD_CENTROID_KEYS: list[str] = [
    "nearest_substation_distance_m", "nearest_hv_line_distance_m", "nearest_hv_line_voltage_kv",
    "grid_capacity_available_mw", "grid_capacity_substation_name", "grid_capacity_node_distance_m",
    "nearest_major_road_distance_m", "nearest_major_road_name", "nearest_rail_line_distance_m",
    "nearest_airport_distance_m", "nearest_airport_name",
    "nearest_natura2000_distance_m", "nearest_natura2000_site_name", "nearest_natura2000_site_type",
]

SLOPE_FILLS = {"flat": "#7CC49A", "gentle": "#E9D27A", "steep": "#EBA55E", "very-steep": "#D96B6B"}

# Every threshold (and its default per building type) lives in criteria.THRESHOLDS; the team can
# change them per project. They are the team's criteria, never presented as rules of law.

# Team values (fields.py TEAM_FIELDS) -> card status. Only what the team entered; never a guess.
CONNECTION_STATUS: dict[str, ResultStatus] = {"at_the_plot": "good", "nearby": "look", "none": "flag"}
CONNECTION_WORDS = {"at_the_plot": "At the plot", "nearby": "Nearby, not at the plot", "none": "None"}
ACCESS_STATUS: dict[str, ResultStatus] = {"paved": "good", "unpaved": "look", "none": "flag"}
ACCESS_WORDS = {"paved": "Paved road at the plot", "unpaved": "Unpaved track at the plot", "none": "No road to the plot"}
PLANNING_WORDS = {"urban": "Urban", "developable": "Developable", "rural": "Rural", "other": "Other"}
_RISK = {"flag": 0, "look": 1, "good": 2}


@dataclass
class Ctx:
    polygon: Polygon  # WGS84 (lng, lat)
    centroid: tuple[float, float]
    samples: list[Sample]
    spacing_m: float
    measurements: dict[str, Measurement]
    crit: Resolved  # the thresholds and deal-breakers this run is judged by
    used: list[Measurement] = field(default_factory=list)

    @property
    def intent(self) -> str:
        return self.crit.intent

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

    def team(self, key: str) -> Measurement | None:
        """The team's value for a field, when the team corrected or filled it (it then wins over
        Locatan's per-point values, which are kept in `replaces`)."""
        meas = self.m(key)
        return meas if meas is not None and meas.provider == "team" and meas.status == "ok" else None


# ---------- helpers ----------


def _num(v: float, digits: int = 0) -> str:
    return f"{v:,.{digits}f}"


def _pct(deg: float) -> float:
    return math.tan(math.radians(deg)) * 100


def _slope_class(deg: float) -> str:
    p = _pct(deg)
    return "flat" if p < 8 else "gentle" if p < 15 else "steep" if p < 25 else "very-steep"


def _source_line(ms: list[Measurement]) -> str:
    """'Source: A · 2024; B · 2026-03', one entry per source name (first vintage seen).
    A source that gives no date says so, instead of looking current."""
    seen: dict[str, str] = {}
    for m in ms:
        if m.status != "ok" or not m.source:
            continue
        name = m.source.split(" (")[0]
        if name not in seen:
            seen[name] = f"{name} · {m.dataset_vintage[:10] if m.dataset_vintage else 'date not given'}"
    parts = list(seen.values())[:3]
    return "Source: " + "; ".join(parts) if parts else "Source: no data returned for the drawn area"


def _worst(statuses: list[ResultStatus]) -> ResultStatus:
    known = [s for s in statuses if s in _RISK]
    return min(known, key=_RISK.__getitem__) if known else "unknown"


def _by(m: Measurement | None) -> str:
    """' (entered by Anna)' for a team value, so the card never passes it off as source data."""
    return f" ({m.source[:1].lower()}{m.source[1:]})" if m is not None and m.provider == "team" and m.source else ""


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
    # "failed" means Locatan did not answer (timeout, rate limit), not that the data does not exist: say so.
    failed = [m for m in ctx.used if m.status == "failed"]
    summary = "No data for the drawn area"
    if failed and len(failed) == len(ctx.used):
        why = next((m.notes for m in failed if m.notes), None)
        summary = "Locatan did not answer"
        meaning = (f"Locatan did not answer for this part{f' ({why})' if why else ''}. Run the analysis again in a "
                   "minute; if it keeps failing, treat this as unknown.")
    return CharacteristicResult(
        id=cid, status="unknown", summary=summary, metric="No data", metric_caption=caption,
        meaning=meaning, rows=rows, source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def _status_from(value: float, good_max: float, flag_above: float) -> ResultStatus:
    return "good" if value <= good_max else "flag" if value > flag_above else "look"


# ---------- one function per characteristic ----------


def _terrain_from_team(ctx: Ctx, t: Measurement) -> CharacteristicResult:
    """The team gave one slope (survey, site visit): it decides the card; the model's points are not used."""
    pct = _pct(float(t.value))
    good_max, flag_above = ctx.crit["terrain.good_max_pct"], ctx.crit["terrain.flag_above_pct"]
    status = _status_from(pct, good_max, flag_above)
    meaning = {
        "good": f"The slope the team reports is within the team's good threshold ({crit.fmt(good_max, '%')}).",
        "look": "The team reports a sloped area. Expect some earthworks, a retaining wall or a stepped foundation.",
        "flag": "The team reports a steep area. Building needs major earthworks, retaining walls or terracing.",
    }[status]
    rows = [("Slope", f"{_num(pct)}% ({_num(float(t.value), 1)}°){_by(t)}")]
    if t.replaces is not None and t.replaces.status == "ok" and isinstance(t.replaces.value, (int, float)):
        rows.append(("Terrain model, steepest point (replaced)", f"{_num(_pct(t.replaces.value))}%"))
    return CharacteristicResult(
        id="terrain", status=status, summary=f"{_num(pct)}% slope{_by(t)}", metric=f"{_num(pct)}%",
        metric_caption="slope entered by the team", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def terrain(ctx: Ctx) -> CharacteristicResult:
    t = ctx.team("slope_deg")
    if t is not None and isinstance(t.value, (int, float)) and not isinstance(t.value, bool):
        return _terrain_from_team(ctx, t)
    ctx.m("slope_deg")
    aspect = ctx.ok("aspect_cardinal")
    vals = [v for _, v in ctx.sample_values("slope_deg") if isinstance(v, (int, float))]
    if not vals:
        return _unknown("terrain", ctx, "median slope across the drawn area",
                        "Locatan returned no slope for the drawn area.", [("Median slope", "No data")])
    pcts = [_pct(v) for v in vals]
    n = len(pcts)
    median, top = statistics.median(pcts), max(pcts)
    steep_pct = ctx.crit["terrain.steep_pct"]
    steep = sum(p > steep_pct for p in pcts)
    good_max, flag_above = ctx.crit["terrain.good_max_pct"], ctx.crit["terrain.flag_above_pct"]
    # Most of the area steep is a red flag even when the median sits just under the line.
    if median > flag_above or steep * 2 > n:
        status: ResultStatus = "flag"
    elif median <= good_max and steep == 0:
        status = "good"
    else:
        status = "look"
    meaning = {
        "good": (f"The median slope is within the team's good threshold ({crit.fmt(good_max, '%')}) and no sample "
                 "point is steep. Slope is unlikely to drive the foundation design; confirm with a survey."),
        "look": (f"{steep} of {n} sample points are steeper than {crit.fmt(steep_pct, '%')}. Expect some earthworks, a retaining "
                 "wall or a stepped foundation on the steeper part." if steep else
                 f"The median slope ({_num(median)}%) is above the team's good threshold "
                 f"({crit.fmt(good_max, '%')}). Expect some earthworks and a stepped foundation."),
        "flag": ((f"Most of the drawn area is steep: {steep} of {n} sample points are steeper than {crit.fmt(steep_pct, '%')} "
                  f"and the median slope is {_num(median)}%." if steep * 2 > n else
                  f"The median slope ({_num(median)}%) is above the team's red-flag threshold "
                  f"({crit.fmt(flag_above, '%')}).") +
                 " Building needs major earthworks, retaining walls or terracing; check the cost early."),
    }[status]
    rows = [
        ("Median slope", f"{_num(median)}%"),
        ("Steepest point", f"{_num(top)}%"),
        (f"Steeper than {crit.fmt(steep_pct, '%')}", f"{steep} of {n} sample points"),
    ]
    if aspect:
        rows.append(("Faces", str(aspect).replace("_", " ")))
    layer = ResultLayer(features=_cells(ctx, lambda s: (
        {"fill": SLOPE_FILLS[_slope_class(s.values["slope_deg"])], "fillOpacity": 0.7}
        if isinstance(s.values.get("slope_deg"), (int, float)) else None)))
    return CharacteristicResult(
        id="terrain", status=status, summary=f"Median {_num(median)}% · {steep} of {n} points over {crit.fmt(steep_pct, '%')}",
        metric=f"{_num(median)}%", metric_caption="median slope across the drawn area", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


def elevation(ctx: Ctx) -> CharacteristicResult:
    m = ctx.m("elevation_m")
    # One height from the team cannot give a range across the area: it is shown beside the model's range.
    t = ctx.team("elevation_m")
    team_row = [("Elevation", f"{t.value} {t.unit or 'm'}{_by(t)}")] if t is not None else []
    pts = [(s, v) for s, v in ctx.sample_values("elevation_m") if isinstance(v, (int, float))]
    if m is None or m.status != "ok" or not pts:
        return _unknown("elevation", ctx, "height difference across the drawn area",
                        "Locatan returned no elevation for the drawn area.", [("Height range", "No data")] + team_row)
    low, high = min(pts, key=lambda p: p[1]), max(pts, key=lambda p: p[1])
    diff = high[1] - low[1]
    dg = 1 if diff < 10 else 0  # "146.2–146.9 m", not "146–146 m"
    good_max, flag_above = ctx.crit["elevation.good_max_m"], ctx.crit["elevation.flag_above_m"]
    status = _status_from(diff, good_max, flag_above)
    meaning = {
        "good": f"The height difference is within the team's good threshold ({crit.fmt(good_max, 'm')}).",
        "look": (f"The height difference is above the team's good threshold ({crit.fmt(good_max, 'm')}). "
                 "Plan the building along the slope to keep earthworks small."),
        "flag": (f"The height difference is above the team's red-flag threshold ({crit.fmt(flag_above, 'm')}). "
                 "Expect terraces or a split-level design."),
    }[status]
    layer = ResultLayer(
        features={"type": "FeatureCollection", "features": []},
        labels=[LayerLabel(at=(low[0].lng, low[0].lat), text=f"{_num(low[1], dg)} m"),
                LayerLabel(at=(high[0].lng, high[0].lat), text=f"{_num(high[1], dg)} m")],
    )
    return CharacteristicResult(
        id="elevation", status=status,
        summary=f"{_num(low[1], dg)}–{_num(high[1], dg)} m · {_num(diff, dg)} m difference",
        metric=f"{_num(diff, dg)} m", metric_caption="height difference across the drawn area", meaning=meaning,
        rows=[("Lowest point", f"{_num(low[1], dg)} m"), ("Highest point", f"{_num(high[1], dg)} m"),
              ("Sample points", f"{len(pts)} of {len(ctx.samples)}")] + team_row,
        source_line=_source_line(ctx.used), measurements=list(ctx.used), layer=layer,
    )


def flood(ctx: Ctx) -> CharacteristicResult:
    plain = ctx.m("within_floodplain_jrc")
    zone, d10, d100, d500 = (ctx.m(k) for k in ("flood_zone", "flood_depth_10y_m", "flood_depth_100y_m", "flood_depth_500y_m"))
    jrc100, near, water = (ctx.m(k) for k in ("flood_depth_100y_jrc_m", "flood_cell_distance_100y_jrc_m", "water_distance_m"))
    if plain is None or plain.status != "ok":
        return _unknown("flood", ctx, "of sample points in the river floodplain",
                        "The flood maps did not answer for the drawn area. Treat flood risk as unknown.",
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
    # A team correction (flood study, ACA report) wins over the maps' points; the maps stay listed below.
    team_plain, team_zone = ctx.team("within_floodplain_jrc"), ctx.team("flood_zone")
    if team_plain is not None:
        share = 100 if team_plain.value is True else 0
    elif team_zone is not None:
        share = 100 if in_zone else 0

    def depth(m: Measurement | None) -> str:
        if m is None:
            return "No data"
        if m.status == "ok":
            return f"up to {m.value:.1f} m"
        return "Not flooded" if m.status == "absent" else "No data"

    if team_plain is not None:
        floods = team_plain.value is True
        status: ResultStatus = "flag" if floods else "good"
        summary = f"{'Floods' if floods else 'Does not flood'}{_by(team_plain)}"
        meaning = ("The team reports that the drawn area floods. Expect a flood study and possible restrictions; "
                   "check with the river basin authority and the town hall." if floods else
                   "The team reports that the drawn area does not flood (for example after a flood study). "
                   "The flood map values below are kept for reference.")
    elif plain.value is True or in_zone:
        status = "flag"
        summary = "Inside a mapped river flood zone"
        if d100 is not None and d100.status == "ok":
            summary += f" · 100-year depth up to {d100.value:.1f} m"
        meaning = ("Part of the drawn area floods in the official river flood maps. Expect a flood study and possible "
                   "restrictions on where and how to build; check with the river basin authority and the town hall.")
    elif near_m is not None and near_m <= ctx.crit["flood.near_m"]:
        status = "look"
        summary = f"Dry in the maps, but flooded ground {fmt_distance(near_m)} away"
        meaning = ("The drawn area itself is outside the mapped flood zones, but flooded ground is very close. "
                   "The maps use 90 m cells at best: check the lowest corner of the drawn area on site.")
    else:
        status = "good"
        summary = "Outside the 10, 100 and 500-year river flood zones"
        meaning = ("The drawn area is outside the mapped river flood zones. These maps cover rivers only, "
                   "not heavy rain or small streams.")

    rows = [] if team_plain is None else [("River floodplain", f"{'Inside' if team_plain.value else 'Outside'}{_by(team_plain)}")]
    rows += [
        ("Flood zone (MITECO)", (str(zone.value) + _by(zone)) if in_zone
         else ("Not in a mapped zone" if zone is not None and zone.status == "absent" else "No data")),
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

    # The per-point map layer would contradict a team correction, so it is left out then.
    layer = None if team_plain is not None or team_zone is not None else ResultLayer(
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
                        "Locatan returned no grid data for the drawn area.", [("Nearest substation", "No data")])
    good_max, flag_above = ctx.crit["electricity.good_max_m"], ctx.crit["electricity.flag_above_m"]
    status = _status_from(sub, good_max, flag_above)
    rows = [("Nearest substation", fmt_distance(sub))]
    if hv is not None:
        rows.append(("Nearest high-voltage line", fmt_distance(hv) + (f" · {_num(kv)} kV" if kv else "")))
    if cap is not None:
        # CNMC publishes capacity for large new demand at a substation node, not for a household supply.
        rows.append(("Capacity for large new loads (CNMC, informative)",
                     f"{_num(cap, 1)} MW" + (f" at the {node} node" if node else "")))
    if node_d is not None:
        rows.append(("Distance to that grid node", fmt_distance(node_d)))
    meaning = ("Low-voltage lines are not in the open data, so the exact connection point is unknown. "
               "The distributor confirms capacity and the connection.")
    if cap is not None:
        meaning += (" The CNMC capacity figure is for large new connections at the substation node and is "
                    "informative only: it does not say whether a house can be connected.")
    if status == "flag":
        meaning = "The grid is far from the drawn area. A new connection may be long and costly. " + meaning
    summary = f"Substation {fmt_distance(sub)}" + (f" · {_num(kv)} kV line {fmt_distance(hv)}" if hv and kv else "")
    return CharacteristicResult(
        id="electricity", status=status, summary=summary, metric=fmt_distance(sub),
        metric_caption="to the nearest grid substation, in a straight line", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def water(ctx: Ctx) -> CharacteristicResult:
    """No open data: only what the team enters (team.water_connection, team.sewer_connection)."""
    w, s = ctx.m("team.water_connection"), ctx.m("team.sewer_connection")
    wv, sv = (m.value if m is not None and m.value in CONNECTION_STATUS else None for m in (w, s))

    def row(m: Measurement | None, v: str | None) -> str:
        return f"{CONNECTION_WORDS[v]}{_by(m)}" if v else "No data · ask the town hall"

    rows = [("Water main", row(w, wv)), ("Sewer", row(s, sv))]
    if wv is None and sv is None:
        return CharacteristicResult(
            id="water", status="unknown", summary="No public network data", metric="No data",
            metric_caption="water and sewer networks are not in Locatan",
            meaning="Municipal water and sewer maps are not public. Ask the town hall or the water company "
                    "whether the street has both networks.",
            rows=rows, source_line="Source: none. Municipal network maps are not open data", measurements=[],
        )
    # Both are needed: with one still missing the card stays unknown (CLAUDE.md rule 3).
    status = _worst([CONNECTION_STATUS[wv], CONNECTION_STATUS[sv]]) if wv and sv else "unknown"
    missing = [label for label, v in (("water", wv), ("sewer", sv)) if v is None]
    summary = f"Water: {CONNECTION_WORDS[wv].lower() if wv else 'no data'} · Sewer: {CONNECTION_WORDS[sv].lower() if sv else 'no data'}"
    meaning = ("Entered by the team, not from open data. Confirm the connection points and fees with the water "
               "company before buying.")
    if missing:
        meaning = f"No answer yet for the {' and '.join(missing)} network: ask the town hall. " + meaning
    return CharacteristicResult(
        id="water", status=status, summary=summary,
        metric=CONNECTION_WORDS[_least(wv, sv)] if wv and sv else "Partly known",
        metric_caption="water and sewer connection, as entered by the team", meaning=meaning, rows=rows,
        source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def _least(*values: str) -> str:
    """The connection value with the worst status, for the card's headline."""
    return min(values, key=lambda v: _RISK[CONNECTION_STATUS[v]])


def road(ctx: Ctx) -> CharacteristicResult:
    d, name = ctx.ok("nearest_major_road_distance_m"), ctx.ok("nearest_major_road_name")
    rail, airport, airport_name = (ctx.ok(k) for k in ("nearest_rail_line_distance_m", "nearest_airport_distance_m",
                                                        "nearest_airport_name"))
    access_m = ctx.m("team.road_access")
    access = access_m.value if access_m is not None and access_m.value in ACCESS_STATUS else None
    access_row = ("Access to the plot", f"{ACCESS_WORDS[access]}{_by(access_m)}" if access else "No data · check on site")
    if d is None and access is None:
        return _unknown("road", ctx, "to the nearest main road", "Locatan returned no road data for the drawn area.",
                        [("Nearest main road", "No data"), access_row])
    statuses: list[ResultStatus] = []
    if d is not None:
        good_max, flag_above = ctx.crit["road.good_max_m"], ctx.crit["road.flag_above_m"]
        statuses.append(_status_from(d, good_max, flag_above))
    if access is not None:
        statuses.append(ACCESS_STATUS[access])
    status = _worst(statuses)
    rows = [access_row]
    if d is not None:
        rows.append(("Nearest main road", f"{name} · {fmt_distance(d)}" if name else fmt_distance(d)))
    if rail is not None:
        rows.append(("Nearest railway line", fmt_distance(rail)))
    if airport is not None:
        rows.append(("Nearest airport", f"{airport_name} · {fmt_distance(airport)}" if airport_name else fmt_distance(airport)))
    # Only main roads are in the data (local streets are licensed for this key): say so, so a
    # street running along the plot is never read as "not measured = no road".
    meaning = ("This is the nearest main road (motorway, trunk or primary), in a straight line, not the "
               "street at the plot edge: local streets are not in the data. ")
    meaning += ("Access to the plot itself was entered by the team." if access else
                "Check the access on site (street, surface, gradient) and record it as the team's answer.")
    parts = ([ACCESS_WORDS[access]] if access else []) + ([f"Main road {name + ' · ' if name else ''}{fmt_distance(d)}"] if d is not None else [])
    return CharacteristicResult(
        id="road", status=status, summary=" · ".join(parts),
        metric=fmt_distance(d) if d is not None else ACCESS_WORDS[access],
        metric_caption=("to the nearest motorway, trunk or primary road, in a straight line" if d is not None
                        else "access to the plot, as entered by the team"),
        meaning=meaning, rows=rows, source_line=_source_line(ctx.used), measurements=list(ctx.used),
    )


def land(ctx: Ctx) -> CharacteristicResult:
    cover, use = ctx.m("land_cover_class"), ctx.m("land_use_class")
    if cover is None or cover.status != "ok":
        return _unknown("land", ctx, "land cover today", "Locatan returned no land cover for the drawn area.",
                        [("Land cover", "No data")])

    def words(m: Measurement | None) -> str:
        if m is None or m.status != "ok":
            return "No data"
        if m.provider == "team":  # one value from the team, no per-point split
            return str(m.value).replace("_", " ") + _by(m)
        dist = m.aggregate.distinct if m.aggregate and m.aggregate.distinct else {str(m.value): 1}
        n = sum(dist.values())
        return ", ".join(f"{k.replace('_', ' ')}" + (f" ({v} of {n} points)" if len(dist) > 1 else "") for k, v in dist.items())

    main = str(cover.value).replace("_", " ")
    plan_m = ctx.m("team.planning_class")
    plan = PLANNING_WORDS.get(plan_m.value) if plan_m is not None and plan_m.status == "ok" else None
    meaning = "This is what covers the land now, from aerial mapping. "
    if plan:
        # Rule 4: a team-entered planning class does not make the card say anything about permission to build.
        meaning += ("The planning class was entered by the team. It does not say whether building is permitted: "
                    "confirm the plan's conditions with the town hall.")
    else:
        meaning += ("The planning class (urban, developable or rural) is not available from Locatan for this area: "
                    "check it at the town hall.")
    return CharacteristicResult(
        # Land cover says what is on the ground, not what the plan allows: the status stays unknown.
        id="land", status="unknown",
        summary=f"{main[:1].upper() + main[1:]} today · " + (f"planning class {plan.lower()}{_by(plan_m)}" if plan
                                                              else "planning class not available"),
        metric=main[:1].upper() + main[1:], metric_caption="land cover today, not the planning class",
        meaning=meaning,
        rows=[("Land cover", words(cover)), ("Land use", words(use)),
              ("Planning class", f"{plan}{_by(plan_m)}" if plan else "No data · ask the town hall")],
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
                        "The protected-area data did not answer for the drawn area.", [("Natura 2000", "No data")])
    team = ctx.team("intersects_natura2000")
    flags = [v for _, v in ctx.sample_values("intersects_natura2000")]
    hit = sum(v is True for v in flags)
    share = (100 if inside.value is True else 0) if team is not None else (100 * hit / len(flags) if flags else 0)
    if inside.value is True:
        status: ResultStatus = "flag"
        summary = "Inside a Natura 2000 site" + (f" · {name}" if name else "")
        meaning = "Part of the drawn area lies in a Natura 2000 site. Works there need an environmental assessment and may be restricted."
    elif dist is not None and dist <= ctx.crit["protected.near_m"]:
        status, summary = "look", f"Natura 2000 site {fmt_distance(dist)} away"
        meaning = "A Natura 2000 site is close. Works near its edge may need an environmental report."
    else:
        status = "good"
        summary = "Outside Natura 2000" + (f" · nearest {fmt_distance(dist)}" if dist is not None else "")
        meaning = "No Natura 2000 site covers the drawn area. Nationally protected areas are checked separately."
    rows = [("Natura 2000", ("Inside" if inside.value else "Outside") + _by(inside))]
    if dist is not None:
        site = f"{name} · " if name else ""
        rows.append(("Nearest site", f"{site}{fmt_distance(dist)}"))
    if kind:
        rows.append(("Site type", {"spa": "Birds (SPA)", "sci": "Habitats (SCI)", "sac": "Habitats (SAC)"}.get(str(kind), str(kind))))
    layer = None if team is not None else ResultLayer(features=_cells(ctx, lambda s: {
        "fill": "#D64545", "fillOpacity": 0.25, "stroke": "#D64545", "width": 1.5, "dashed": True}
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
          measurements: dict[str, Measurement], intent: str, criteria: Resolved | None = None) -> CharacteristicResult:
    """One card, judged by `criteria` (the defaults for `intent` when None)."""
    used = criteria if criteria is not None else crit.resolve(None, intent)
    ctx = Ctx(polygon=shape(polygon), centroid=centroid, samples=samples, spacing_m=spacing_m,
              measurements=measurements, crit=used)
    result = BUILDERS[cid](ctx)
    result.criteria = crit.text(cid, used)
    return result


# ---------- Report charts: only from sample points and cited measurements ----------

SLOPE_CLASSES = [("0–8%", 0.0, 8.0, SLOPE_FILLS["flat"]), ("8–15%", 8.0, 15.0, SLOPE_FILLS["gentle"]),
                 ("15–25%", 15.0, 25.0, SLOPE_FILLS["steep"]), (">25%", 25.0, math.inf, SLOPE_FILLS["very-steep"])]

DISTANCES = [  # (label, measurement key, characteristic that asks for it)
    ("Substation", "nearest_substation_distance_m", "electricity"),
    ("High-voltage line", "nearest_hv_line_distance_m", "electricity"),
    ("Main road", "nearest_major_road_distance_m", "road"),
    ("Railway line", "nearest_rail_line_distance_m", "road"),
    ("River or lake", "water_distance_m", "flood"),
]


def _shares(counts: list[int]) -> list[int]:
    """Whole percentages that add up to exactly 100 (largest remainder)."""
    total = sum(counts)
    raw = [100 * c / total for c in counts]
    out = [int(r) for r in raw]
    for i in sorted(range(len(raw)), key=lambda i: raw[i] - out[i], reverse=True)[: 100 - sum(out)]:
        out[i] += 1
    return out


def _chart_source(ms: list[Measurement], extra: str = "") -> str:
    line = _source_line(ms).removeprefix("Source: ")
    return f"{line} · {extra}" if extra else line


def slope_chart(samples: list[Sample], measurements: dict[str, Measurement]) -> SlopeChart | None:
    m = measurements.get("slope_deg")
    if m is None or m.provider == "team":  # the team's single slope replaces the per-point model
        return None
    pcts = [_pct(s.values["slope_deg"]) for s in samples if isinstance(s.values.get("slope_deg"), (int, float))]
    if not pcts:
        return None
    counts = [sum(lo <= p < hi for p in pcts) for _, lo, hi, _ in SLOPE_CLASSES]
    return SlopeChart(
        classes=[SlopeClass(label=label, pct=share, color=color)
                 for (label, _, _, color), share in zip(SLOPE_CLASSES, _shares(counts))],
        n=len(pcts), source=_chart_source([m], f"{len(pcts)} sample points"),
    )


def elevation_chart(samples: list[Sample], measurements: dict[str, Measurement]) -> ElevationChart | None:
    """Heights of the sample points, by distance along the line from the lowest to the highest one."""
    m = measurements.get("elevation_m")
    if m is None or m.provider == "team":
        return None
    pts = [(s, float(s.values["elevation_m"])) for s in samples if isinstance(s.values.get("elevation_m"), (int, float))]
    if len(pts) < 2:
        return None
    (low, h_low), (high, h_high) = min(pts, key=lambda p: p[1]), max(pts, key=lambda p: p[1])
    m_lng = 111_320 * math.cos(math.radians(low.lat))

    def xy(s: Sample) -> tuple[float, float]:
        return (s.lng - low.lng) * m_lng, (s.lat - low.lat) * 111_320

    ax, ay = xy(high)
    span = math.hypot(ax, ay)
    if span == 0:
        return None
    along = sorted(((xy(s)[0] * ax + xy(s)[1] * ay) / span, h) for s, h in pts)
    start = along[0][0]
    points = [(round(d - start, 1), round(h, 1)) for d, h in along]
    return ElevationChart(points=points, min=round(h_low, 1), max=round(h_high, 1), length=points[-1][0],
                          source=_chart_source([m], f"{len(pts)} sample points"))


def distance_chart(ids: list[str], measurements: dict[str, Measurement]) -> DistanceChart | None:
    used, items = [], []
    for label, key, cid in DISTANCES:
        m = measurements.get(key)
        if cid in ids and m is not None and m.status == "ok" and isinstance(m.value, (int, float)):
            items.append(DistanceItem(label=label + (" (team)" if m.provider == "team" else ""), metres=round(float(m.value))))
            used.append(m)
    return DistanceChart(items=items, source=_chart_source(used)) if items else None


def build_charts(ids: list[str], samples: list[Sample], measurements: dict[str, Measurement]) -> Charts:
    return Charts(
        slope=slope_chart(samples, measurements) if "terrain" in ids else None,
        elevation=elevation_chart(samples, measurements) if "elevation" in ids else None,
        distances=distance_chart(ids, measurements),
    )


def verdict(results: list[CharacteristicResult], dealbreakers: list[str] | None = None) -> Verdict:
    """Fixed verdict wording (CLAUDE.md rule 4) for a set of characteristic results.

    Only a red flag on a characteristic the team counts as a deal-breaker gives "Deal-breaker
    failed"; other red flags are points to look at. A deal-breaker without data means "Not enough
    data", as in rules.verdict: missing data is never a pass.
    """
    breakers = set(DEFAULT_DEALBREAKERS if dealbreakers is None else dealbreakers)
    count = {s: sum(r.status == s for r in results) for s in ("good", "look", "flag", "unknown")}
    parts = [f"{count['good']} good", f"{count['look']} to look at",
             f"{count['flag']} red flag{'' if count['flag'] == 1 else 's'}"]
    if count["unknown"]:
        parts.append(f"{count['unknown']} no data")
    failed = [r for r in results if r.status == "flag" and r.id in breakers]
    unknown_breakers = [r for r in results if r.status == "unknown" and r.id in breakers]
    if not results or count["unknown"] == len(results):
        level = "not_enough_data"
    elif failed:
        level = "dealbreaker_failed"
        parts.append("deal-breaker: " + ", ".join(INFO[r.id].title for r in failed))
    elif unknown_breakers:
        level = "not_enough_data"
        parts.append("no data for deal-breaker: " + ", ".join(INFO[r.id].title for r in unknown_breakers))
    elif count["flag"] or count["look"] or count["unknown"]:
        level = "look_at"
    else:
        level = "all_met"
    return Verdict(level=level, label=VERDICT_LABELS[level], summary=" · ".join(parts))
