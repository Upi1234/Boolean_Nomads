"""Criteria engine. Pure functions, no I/O.

Hard rules (CLAUDE.md): any status other than ok gives `unknown`, never a pass; verdict wording
is fixed; the LLM never decides pass or fail.
"""

from __future__ import annotations

from typing import Any

from .fields import BY_KEY, CLASS_ORDER, TEAM_BY_KEY
from .measure import describe
from .models import Check, Measurement, Rule, Verdict

PRESETS: dict[str, dict[str, Any]] = {
    "apartment_block": {
        "label": "Apartment block",
        "rules": [
            Rule(id="floodplain", field_key="within_floodplain_jrc", op="==", threshold=False,
                 kind="dealbreaker", label="Not in river floodplain"),
            Rule(id="slope", field_key="slope_deg", op="<=", threshold=6,
                 kind="dealbreaker", label="Gentle slope"),
            Rule(id="wildfire", field_key="wildfire_static_risk_class", op="<=", threshold="moderate",
                 kind="dealbreaker", label="Low wildfire risk"),
            Rule(id="natura", field_key="intersects_natura2000", op="==", threshold=False,
                 kind="dealbreaker", label="Outside Natura 2000"),
            Rule(id="seveso", field_key="distance_to_nearest_seveso_m", op=">=", threshold=2000,
                 kind="preference", label="Away from Seveso sites"),
            Rule(id="road", field_key="nearest_major_road_distance_m", op="<=", threshold=1000,
                 kind="preference", label="Major road nearby"),
            Rule(id="substation", field_key="nearest_substation_distance_m", op="<=", threshold=3000,
                 kind="preference", label="Grid substation nearby"),
            Rule(id="school", field_key="nearest_school_distance_m", op="<=", threshold=1000,
                 kind="preference", label="School nearby"),
        ],
    }
}

VERDICT_LABELS = {
    "all_met": "Meets all criteria",
    "look_at": "Meets criteria with points to look at",
    "dealbreaker_failed": "Deal-breaker failed",
    "not_enough_data": "Not enough data",
}


def preset_rules(preset: str) -> list[Rule]:
    return [r.model_copy() for r in PRESETS[preset]["rules"]]


def _compare(value: Any, op: str, threshold: Any) -> bool:
    if op == "==":
        return value == threshold
    if op == "!=":
        return value != threshold
    if op == "<=":
        return value <= threshold
    if op == ">=":
        return value >= threshold
    if op == "<":
        return value < threshold
    if op == ">":
        return value > threshold
    raise ValueError(f"Unknown operator {op}")


def _normalise(key: str, value: Any, threshold: Any) -> tuple[Any, Any] | None:
    """Make value and threshold comparable, or None when they are not (-> unknown)."""
    if key in CLASS_ORDER:
        order = CLASS_ORDER[key]
        if value not in order or threshold not in order:
            return None
        return order.index(value), order.index(threshold)
    if isinstance(threshold, bool) or isinstance(value, bool):
        return (value, threshold) if isinstance(value, bool) and isinstance(threshold, bool) else None
    if isinstance(threshold, (int, float)):
        return (value, threshold) if isinstance(value, (int, float)) else None
    return (value, threshold) if isinstance(value, str) and isinstance(threshold, str) else None


def evaluate_rule(rule: Rule, m: Measurement | None) -> Check:
    if m is None or m.status != "ok" or m.value is None:
        return Check(rule=rule, measurement=m, result="unknown",
                     detail=describe(m) if m else "Not measured")
    pair = _normalise(rule.field_key, m.value, rule.threshold)
    if pair is None:
        return Check(rule=rule, measurement=m, result="unknown", detail=describe(m))
    ok = _compare(pair[0], rule.op, pair[1])
    return Check(rule=rule, measurement=m, result="pass" if ok else "fail", detail=describe(m))


def evaluate(rules: list[Rule], measurements: dict[str, Measurement]) -> list[Check]:
    return [evaluate_rule(r, measurements.get(r.field_key)) for r in rules if r.enabled]


def verdict(checks: list[Check]) -> Verdict:
    if not checks:
        return Verdict(level="not_enough_data", label=VERDICT_LABELS["not_enough_data"], summary="No criteria set")
    met = sum(c.result == "pass" for c in checks)
    failed_db = [c for c in checks if c.rule.kind == "dealbreaker" and c.result == "fail"]
    unknown_db = [c for c in checks if c.rule.kind == "dealbreaker" and c.result == "unknown"]
    soft = [c for c in checks if c.rule.kind == "preference" and c.result != "pass"]
    unknown = sum(c.result == "unknown" for c in checks)

    summary = f"Meets {met} of {len(checks)} criteria"
    if failed_db:
        level = "dealbreaker_failed"
        names = ", ".join(c.rule.label for c in failed_db)
        summary += f", {len(failed_db)} deal-breaker{'s' if len(failed_db) > 1 else ''} failed: {names}"
    elif unknown_db:
        level = "not_enough_data"
        summary += f", no data for {len(unknown_db)} deal-breaker{'s' if len(unknown_db) > 1 else ''}"
    elif soft:
        level = "look_at"
        if unknown:
            summary += f", {unknown} without data"
    else:
        level = "all_met"
    return Verdict(level=level, label=VERDICT_LABELS[level], summary=summary)


def rule_fields() -> list[str]:
    """Field keys a rule may use: the measured keys with a scalar value, and the team fields."""
    return [k for k in BY_KEY if k != "declared_rent_reference"] + list(TEAM_BY_KEY)
