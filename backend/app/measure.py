"""Raw Locatan field results -> Measurement. Pure functions, no I/O.

A raw field result is one entry of a Locatan fetch response's `fields` object:
{"value", "status", "unit", "source", "source_url", "licence", "dataset_vintage", "confidence", "notes"}.
"""

from __future__ import annotations

import math
from collections import Counter
from typing import Any

from .fields import BY_KEY, CLASS_ORDER, Field
from .models import Aggregate, Measurement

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
