"""Raw Locatan field results -> Measurement. Pure functions, no I/O.

A raw field result is one entry of a Locatan fetch response's `fields` object:
{"value", "status", "unit", "source", "source_url", "licence", "dataset_vintage", "confidence", "notes"}.
"""

from __future__ import annotations

import math
from collections import Counter
from typing import Any

from .fields import BY_KEY, CLASS_ORDER, TEAM_BY_KEY, Field
from .models import Aggregate, AreaSummary, Measurement, TeamValue

STATUSES = ("ok", "absent", "out_of_coverage", "failed", "licence_restricted")
# When no sample is ok, report the most informative status seen.
_STATUS_PRIORITY = ("absent", "out_of_coverage", "licence_restricted", "failed")
_GRAIN = {"point": "point", "municipality": "municipality", "census_tract": "census_tract"}


def _status(raw: dict[str, Any] | None) -> str:
    s = (raw or {}).get("status")
    return s if s in STATUSES else "failed"


def _base(field: Field, raw: dict[str, Any] | None) -> dict[str, Any]:
    raw = raw or {}
    return {
        "key": field.key,
        "label": field.label,
        "unit": raw.get("unit"),
        "source": raw.get("source"),
        "source_url": raw.get("source_url"),
        "licence": raw.get("licence"),
        "attribution": raw.get("attribution"),
        "dataset_vintage": raw.get("dataset_vintage"),
        "confidence": raw.get("confidence"),
        "notes": raw.get("notes"),
        "grain": _GRAIN[field.grain],
    }


def from_raw(key: str, raw: dict[str, Any] | None) -> Measurement:
    """One field fetched at one point (the centroid)."""
    field = BY_KEY[key]
    status = _status(raw)
    value = raw.get("value") if raw and status == "ok" else None
    if status == "ok" and value is None:
        status = "absent"
    return Measurement(**_base(field, raw), value=value, status=status)


def _rank(key: str, value: Any) -> int:
    order = CLASS_ORDER.get(key, [])
    # A class the table does not know counts as the worst, so it is never hidden.
    return order.index(value) if value in order else len(order)


def aggregate(key: str, raws: list[dict[str, Any] | None]) -> Measurement:
    """One field fetched at every sample point, combined into a plot value."""
    field = BY_KEY[key]
    n = len(raws)
    oks = [r for r in raws if _status(r) == "ok" and r.get("value") is not None]
    if not oks:
        seen = Counter(_status(r) for r in raws)
        status = next((s for s in _STATUS_PRIORITY if seen.get(s)), "failed")
        first = next((r for r in raws if _status(r) == status), None)
        return Measurement(
            **_base(field, first),
            value=None,
            status=status,
            aggregate=Aggregate(method=field.agg or "max", n=n, n_ok=0),
        )

    values = [r["value"] for r in oks]
    agg = Aggregate(method=field.agg or "max", n=n, n_ok=len(oks))
    numeric = [v for v in values if isinstance(v, (int, float)) and not isinstance(v, bool)]
    if numeric and len(numeric) == len(values):
        agg.min, agg.max = min(numeric), max(numeric)
        agg.mean = round(sum(numeric) / len(numeric), 3)

    method = field.agg
    if method in ("range", "max"):
        value = agg.max
    elif method == "min":
        value = agg.min
    elif method == "any":
        value = any(v is True for v in values)
        n_true = sum(v is True for v in values)
        agg.distinct = {"true": n_true, "false": len(values) - n_true}
    elif method == "worst":
        value = max(values, key=lambda v: _rank(key, v))
    elif method == "mode":
        value = Counter(values).most_common(1)[0][0]
    elif method == "distinct":
        counts = Counter(str(v) for v in values)
        agg.distinct = dict(counts.most_common())
        value = counts.most_common(1)[0][0]
    else:
        value = values[0]

    # Source metadata is the same for every sample of a field; take the worst sample's for notes.
    pick = oks[0]
    if method in ("max", "range", "worst", "any"):
        pick = max(oks, key=lambda r: _sort_key(key, r["value"]))
    elif method == "min":
        pick = min(oks, key=lambda r: _sort_key(key, r["value"]))
    return Measurement(**_base(field, pick), value=value, status="ok", aggregate=agg)


def _sort_key(key: str, v: Any) -> float:
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v)
    return float(_rank(key, v))


# ---------- Team values ----------


def check_team_value(key: str, value: Any) -> Any:
    """The value to store for `key`, or ValueError. Team keys have fixed input types; a Locatan key
    takes what that field holds (number, text or yes/no)."""
    if key in TEAM_BY_KEY:
        f = TEAM_BY_KEY[key]
        if f.input == "number":
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                raise ValueError(f"{f.label} must be a number")
            if key == "team.plot_area_m2" and value <= 0:
                raise ValueError("Plot area must be more than 0")
            return value
        if f.input == "choice":
            if value not in f.choices:
                raise ValueError(f"{f.label} must be one of: {', '.join(f.choices)}")
            return value
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{f.label} must be text")
        return value.strip()
    if key not in BY_KEY:
        raise ValueError(f"Unknown field {key}")
    if value is None or isinstance(value, (dict, list)) or (isinstance(value, float) and not math.isfinite(value)):
        raise ValueError("Give a number, text or true/false")
    return value.strip() if isinstance(value, str) else value


_UNIT_ALIASES = {"m²": "m2", "m^2": "m2", "°": "deg", "degrees": "deg"}


def check_team_unit(key: str, value: Any, unit: str | None, locatan_unit: str | None) -> tuple[Any, str | None]:
    """(value, unit) to store, or ValueError. A unit must match the field's own: a number is never
    read in the wrong unit. Hectares are converted for the plot area, the one place they are common."""
    u = (unit or "").strip() or None
    u = _UNIT_ALIASES.get(u, u) if u else None
    if key in TEAM_BY_KEY:
        want = TEAM_BY_KEY[key].unit
        if want is None:
            if u is not None:
                raise ValueError(f"{TEAM_BY_KEY[key].label} takes no unit")
            return value, None
        if u is None or u == want:
            return value, want
        if key == "team.plot_area_m2" and u == "ha":
            return value * 10_000, want
        raise ValueError(f"{TEAM_BY_KEY[key].label} is in {want}, not {unit}")
    want = _UNIT_ALIASES.get(locatan_unit, locatan_unit) if locatan_unit else None
    if u is not None and want is not None and u != want:
        raise ValueError(f"{key} is in {locatan_unit}, not {unit}")
    return value, u or locatan_unit


def team_measurement(tv: TeamValue, replaces: Measurement | None) -> Measurement:
    """CLAUDE.md "The users are a provider too": a team value as a cited Measurement."""
    team_field, field = TEAM_BY_KEY.get(tv.key), BY_KEY.get(tv.key)
    label = team_field.label if team_field else field.label if field else tv.key
    unit = tv.unit or (team_field.unit if team_field else replaces.unit if replaces else None)
    return Measurement(
        key=tv.key, provider="team", label=label, value=tv.value, unit=unit, status="ok",
        grain=field.grain if field else "plot", source=f"Entered by {tv.author}",
        dataset_vintage=tv.entered_at[:10], confidence=None, notes=tv.note,
        replaces=replaces if replaces is not None and replaces.provider == "locatan" else None,
    )


def with_team_values(measurements: dict[str, Measurement], team: dict[str, TeamValue]) -> dict[str, Measurement]:
    """The measurements checks and cards use: Locatan's, with each team value standing in for its key.
    Neither input is changed; removing a team value brings the Locatan value back."""
    out = dict(measurements)
    for key, tv in team.items():
        out[key] = team_measurement(tv, measurements.get(key))
    return out


# ---------- Plot area: the drawn outline is not the plot ----------

AREA_MISMATCH = 0.20  # drawn and stated areas further apart than this get a note


def round_sig(x: float, digits: int = 2) -> float:
    """3,827 -> 3,800; 1,025 -> 1,000; 245 -> 250. A drawing is not more precise than that."""
    if x <= 0:
        return 0
    step = 10 ** (int(math.floor(math.log10(x))) - digits + 1)
    return float(math.floor(x / step + 0.5) * step)  # half up: round() would give 245 -> 240


def fmt_area(m2: float) -> str:
    return f"{m2:,.0f} m²"


def area_summary(drawn_m2: float, stated: Measurement | None) -> AreaSummary:
    drawn = Measurement(
        key="drawn_area_m2", provider="team", label="Outline drawn on the map", value=round_sig(drawn_m2),
        unit="m2", status="ok", grain="plot", source="Computed from the outline drawn on the map",
        confidence="low", notes="Measured from the drawing, not a surveyed or legal area. Rounded.",
    )
    if stated is None or stated.status != "ok" or not isinstance(stated.value, (int, float)) or stated.value <= 0:
        return AreaSummary(drawn=drawn, stated=None)
    ratio = drawn_m2 / stated.value
    note = None
    if abs(ratio - 1) > AREA_MISMATCH:
        who = stated.source[:1].lower() + stated.source[1:] if stated.source else "the team"
        if ratio >= 1.5:
            size = f"{ratio:.1f} × the plot area"
        elif ratio > 1:
            size = f"{(ratio - 1) * 100:.0f}% larger than the plot area"
        else:
            size = f"{(1 - ratio) * 100:.0f}% smaller than the plot area"
        cover = "only the lot" if ratio > 1 else "the whole lot"
        note = (f"The outline drawn on the map (≈ {fmt_area(drawn.value)}) is {size} {who} "
                f"({fmt_area(stated.value)}). Check that the drawing covers {cover} you are assessing: "
                f"the results describe the drawn area.")
    return AreaSummary(drawn=drawn, stated=stated, note=note)


# ---------- Words for the checks panel and the report ----------


def _num(v: float) -> str:
    if abs(v) >= 1000:
        return f"{v:,.0f}"
    if abs(v) >= 100:
        return f"{v:.0f}"
    return f"{v:.2f}".rstrip("0").rstrip(".") if abs(v) < 10 else f"{v:.1f}".rstrip("0").rstrip(".")


def fmt_distance(m: float) -> str:
    return f"{m / 1000:.1f} km" if m >= 1000 else f"{m:.0f} m"


def describe(m: Measurement) -> str:
    """The measured value in words. Every number comes from the measurement itself."""
    if m.status != "ok":
        return {
            "absent": "No value at this plot",
            "out_of_coverage": "Not covered by the source here",
            "failed": "Source did not answer",
            "licence_restricted": "Not available with this licence",
        }[m.status]
    v, a = m.value, m.aggregate
    points = f" ({a.n_ok} of {a.n} points)" if a and a.n > 1 else ""
    if m.key == "slope_deg" and a and a.max is not None:
        pct = math.tan(math.radians(a.max)) * 100
        return f"Max {_num(a.max)}° ({_num(pct)}%), mean {_num(a.mean or 0)}°{points}"
    if m.key == "elevation_m" and a and a.min is not None:
        return f"{_num(a.min)}–{_num(a.max)} m, {_num(a.max - a.min)} m difference{points}"
    if isinstance(v, bool):
        yes = {"within_floodplain_jrc": "Inside the 500-year river floodplain",
               "intersects_natura2000": "Inside a Natura 2000 site"}
        no = {"within_floodplain_jrc": "Outside the 500-year river floodplain",
              "intersects_natura2000": "Outside Natura 2000 sites"}
        text = (yes if v else no).get(m.key, "Yes" if v else "No")
        if v and a and a.distinct and a.n > 1:
            return f"{text} at {a.distinct['true']} of {a.n} points"
        return text + points
    if isinstance(v, (int, float)):
        if m.unit == "m" and m.key.endswith("distance_m"):
            return fmt_distance(v)
        return f"{_num(v)} {m.unit}".strip() if m.unit else _num(v)
    if isinstance(v, str):
        text = v.replace("_", " ")
        return text[:1].upper() + text[1:] + points
    return "See report"
