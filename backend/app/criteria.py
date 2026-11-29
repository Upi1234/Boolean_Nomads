"""The team's criteria: the thresholds that turn measurements into good / look at / red flag, and
which characteristics count as deal-breakers. Pure functions, no I/O.

Every threshold lives in THRESHOLDS, with its default per building type. A project stores only the
team's overrides (Project.criteria); `resolve` merges them with the defaults for one building type.
These are the team's own criteria for its decision, never planning or legal rules (CLAUDE.md rule 4).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from .models import DEFAULT_DEALBREAKERS, CharacteristicId, Criteria

# Building types that have their own defaults; the frontend's house types are judged as a house.
_BASE_INTENTS = ("house", "extension", "agricultural", "small-block")
_ALIASES = {"single-family": "house", "semi-detached": "house"}

INTENT_WORDS = {
    "single-family": "a single-family house", "semi-detached": "a semi-detached house",
    "small-block": "a small block of flats", "house": "a house", "extension": "an extension",
    "agricultural": "an agricultural building",
}


@dataclass(frozen=True)
class Threshold:
    key: str
    characteristic: CharacteristicId
    label: str  # what the number is, for the configure step
    unit: str  # "%" or "m"
    min: float
    max: float
    step: float
    defaults: dict[str, float]  # by base building type (see _BASE_INTENTS)
    help: str = ""

    def default(self, intent: str) -> float:
        return self.defaults[_ALIASES.get(intent, intent if intent in self.defaults else "house")]


def _same(v: float) -> dict[str, float]:
    return {i: v for i in _BASE_INTENTS}


def _by(house: float, extension: float, agricultural: float, small_block: float) -> dict[str, float]:
    return {"house": house, "extension": extension, "agricultural": agricultural, "small-block": small_block}


# Today's values, unchanged: to be tuned by the team. Order = the order the configure step lists them.
THRESHOLDS: list[Threshold] = [
    Threshold("terrain.good_max_pct", "terrain", "Good up to (median slope)", "%", 0, 100, 1, _by(12, 12, 15, 10)),
    Threshold("terrain.flag_above_pct", "terrain", "Red flag above (median slope)", "%", 0, 100, 1, _by(30, 30, 35, 25)),
    Threshold("terrain.steep_pct", "terrain", "A sample point is steep above", "%", 1, 100, 1, _same(25),
              help="Most sample points steeper than this is a red flag too."),
    Threshold("elevation.good_max_m", "elevation", "Good up to (height difference)", "m", 0, 500, 1, _by(10, 5, 15, 8)),
    Threshold("elevation.flag_above_m", "elevation", "Red flag above (height difference)", "m", 0, 500, 1, _by(30, 20, 40, 25)),
    Threshold("flood.near_m", "flood", "Look at when flooded ground is within", "m", 0, 550, 10, _same(200),
              help="The flood map is searched up to about 550 m from the plot."),
    Threshold("electricity.good_max_m", "electricity", "Good up to (nearest substation)", "m", 0, 100_000, 100,
              _by(2000, 2000, 3000, 1500)),
    Threshold("electricity.flag_above_m", "electricity", "Red flag above (nearest substation)", "m", 0, 100_000, 100,
              _by(10_000, 10_000, 15_000, 8000)),
    # A house is reached by local streets, so a main road a few km away is normal; heavy farm traffic needs it closer.
    Threshold("road.good_max_m", "road", "Good up to (nearest main road)", "m", 0, 100_000, 100,
              _by(5000, 5000, 2000, 3000)),
    Threshold("road.flag_above_m", "road", "Red flag above (nearest main road)", "m", 0, 100_000, 100,
              _by(15_000, 15_000, 10_000, 10_000)),
    Threshold("protected.near_m", "protected", "Look at when a Natura 2000 site is within", "m", 0, 20_000, 100, _same(500)),
]
BY_KEY: dict[str, Threshold] = {t.key: t for t in THRESHOLDS}

# (good up to, red flag above): the red flag can never be stricter (lower) than the good threshold.
PAIRS: list[tuple[str, str]] = [
    ("terrain.good_max_pct", "terrain.flag_above_pct"),
    ("elevation.good_max_m", "elevation.flag_above_m"),
    ("electricity.good_max_m", "electricity.flag_above_m"),
    ("road.good_max_m", "road.flag_above_m"),
]

# Land cover is shown for information and never gives a pass or a red flag, so as a deal-breaker
# it would hold every verdict at "Not enough data".
NOT_DEALBREAKERS: frozenset[str] = frozenset({"land"})


class CriteriaError(ValueError):
    """The team's criteria cannot be used as given (unknown key, out of range, contradictory)."""


@dataclass(frozen=True)
class Resolved:
    """The criteria actually used for one run: defaults for the building type plus the team's overrides."""

    intent: str
    values: dict[str, float]
    changed: frozenset[str]  # keys the team set to something other than the default
    dealbreakers: list[str]

    def __getitem__(self, key: str) -> float:
        return self.values[key]


def _n(v: float) -> str:
    """12 -> "12", 12.5 -> "12.5", 12.25 -> "12.3": never rounds a team's value away silently."""
    return f"{v:,.0f}" if float(v).is_integer() else f"{v:,.2f}".rstrip("0").rstrip(".")


def fmt(v: float, unit: str) -> str:
    if unit == "m" and v >= 1000:
        return f"{_n(v / 1000)} km"
    return f"{_n(v)}%" if unit == "%" else f"{_n(v)} m"


def check_value(key: str, value: object) -> float:
    t = BY_KEY.get(key)
    if t is None:
        raise CriteriaError(f"Unknown criterion {key}")
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise CriteriaError(f"{t.label} must be a number")
    if not t.min <= value <= t.max:
        raise CriteriaError(f"{t.label} must be between {fmt(t.min, t.unit)} and {fmt(t.max, t.unit)}")
    return float(value)


def check_dealbreakers(ids: list[str] | None) -> list[str] | None:
    if ids is None:
        return None
    bad = [i for i in ids if i in NOT_DEALBREAKERS]
    if bad:
        raise CriteriaError("Land cover is never judged good or a red flag, so it cannot be a deal-breaker")
    return list(dict.fromkeys(ids))


def resolve(c: Criteria | None, intent: str) -> Resolved:
    """Defaults for `intent`, the team's overrides on top. Raises CriteriaError when the result
    contradicts itself (a red flag stricter than its good threshold)."""
    c = c or Criteria()
    values = {t.key: t.default(intent) for t in THRESHOLDS}
    for key, v in c.thresholds.items():
        values[key] = check_value(key, v)
    for good, flag in PAIRS:
        if values[flag] < values[good]:
            g, f = BY_KEY[good], BY_KEY[flag]
            raise CriteriaError(f"{f.label} ({fmt(values[flag], f.unit)}) cannot be lower than "
                                f"{g.label.lower()} ({fmt(values[good], g.unit)}) for {INTENT_WORDS.get(intent, intent)}")
    changed = frozenset(k for k, v in values.items() if v != BY_KEY[k].default(intent))
    dealbreakers = check_dealbreakers(c.dealbreakers)
    return Resolved(intent=intent, values=values, changed=changed,
                    dealbreakers=list(DEFAULT_DEALBREAKERS) if dealbreakers is None else dealbreakers)


def merge(c: Criteria, thresholds: dict[str, float | None], dealbreakers: list[str] | None, set_dealbreakers: bool) -> Criteria:
    """A partial update: a threshold set to None goes back to the default, as does `dealbreakers` None."""
    out = dict(c.thresholds)
    for key, v in thresholds.items():
        if v is None:
            if key not in BY_KEY:
                raise CriteriaError(f"Unknown criterion {key}")
            out.pop(key, None)
        else:
            out[key] = check_value(key, v)
    db = check_dealbreakers(dealbreakers) if set_dealbreakers else c.dealbreakers
    return Criteria(thresholds=out, dealbreakers=db)  # type: ignore[arg-type]


def defaults(intent: str) -> dict:
    """What GET /api/criteria/defaults returns: every threshold with its default for `intent`."""
    return {
        "intent": intent,
        "thresholds": [
            {"key": t.key, "characteristic": t.characteristic, "label": t.label, "unit": t.unit,
             "min": t.min, "max": t.max, "step": t.step, "default": t.default(intent), "help": t.help or None}
            for t in THRESHOLDS
        ],
        "pairs": [list(p) for p in PAIRS],
        "dealbreakers": list(DEFAULT_DEALBREAKERS),
        "notDealbreakers": sorted(NOT_DEALBREAKERS),
    }


# ---------- The criteria line on each card ----------


def _v(r: Resolved, key: str) -> str:
    t = BY_KEY[key]
    return fmt(r[key], t.unit) + (" (changed by the team)" if key in r.changed else "")


def text(cid: str, r: Resolved) -> str:
    """'Judged for a single-family house: good up to 12% median slope; red flag above 30% or when
    most points are over 25%.' Built from the values used; team changes are marked."""
    rule = {
        "terrain": (f"good up to a median slope of {_v(r, 'terrain.good_max_pct')}; red flag above "
                    f"{_v(r, 'terrain.flag_above_pct')} or when most sample points are over {_v(r, 'terrain.steep_pct')}"),
        "elevation": (f"good up to a height difference of {_v(r, 'elevation.good_max_m')}; "
                      f"red flag above {_v(r, 'elevation.flag_above_m')}"),
        "flood": ("red flag when any sample point is in a mapped river flood zone; look at when flooded "
                  f"ground is within {_v(r, 'flood.near_m')}"),
        "electricity": (f"good when the nearest substation is within {_v(r, 'electricity.good_max_m')}; "
                        f"red flag beyond {_v(r, 'electricity.flag_above_m')}"),
        "water": ("good when the team reports water and sewer at the plot; look at when one is only nearby; "
                  "red flag when one is missing; no data until both are entered"),
        "road": (f"good when the nearest main road is within {_v(r, 'road.good_max_m')}; red flag beyond "
                 f"{_v(r, 'road.flag_above_m')}; access entered by the team counts too (unpaved: look at, none: red flag)"),
        "land": "not judged; land cover is shown for information and never gives a pass or a red flag",
        "protected": ("red flag when any sample point is inside a Natura 2000 site; look at when a site is within "
                      f"{_v(r, 'protected.near_m')}"),
    }[cid]
    out = f"Judged for {INTENT_WORDS.get(r.intent, r.intent)}: {rule}."
    if cid in r.dealbreakers:
        out += " A deal-breaker for the team."
    return out
