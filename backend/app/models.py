"""The data contract. frontend/src/types.ts mirrors this file: change both in the same commit."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Status = Literal["ok", "absent", "out_of_coverage", "failed", "licence_restricted"]
Op = Literal["<=", ">=", "==", "!=", "<", ">"]
RuleKind = Literal["dealbreaker", "preference"]
CheckResult = Literal["pass", "fail", "unknown"]
VerdictLevel = Literal["all_met", "look_at", "dealbreaker_failed", "not_enough_data"]


class Aggregate(BaseModel):
    """How a value was combined over the sample points of the plot."""

    method: str  # range | max | min | any | worst | mode | distinct
    n: int  # sample points asked
    n_ok: int  # sample points that returned a value
    min: float | None = None
    max: float | None = None
    mean: float | None = None
    distinct: dict[str, int] | None = None  # value -> number of samples, for class fields


class Measurement(BaseModel):
    key: str
    provider: str = "locatan"
    label: str
    value: Any = None
    unit: str | None = None
    status: Status
    grain: Literal["plot", "point", "municipality", "census_tract"] = "point"
    source: str | None = None
    source_url: str | None = None
    licence: str | None = None
    attribution: str | None = None
    dataset_vintage: str | None = None
    confidence: str | None = None
    notes: str | None = None
    aggregate: Aggregate | None = None


class Rule(BaseModel):
    id: str
    field_key: str
    op: Op
    threshold: float | str | bool
    kind: RuleKind
    label: str
    enabled: bool = True


class Check(BaseModel):
    rule: Rule
    measurement: Measurement | None
    result: CheckResult
    detail: str  # the measured value in words, e.g. "Max 0.9° (1.6%) over 12 points"


class Verdict(BaseModel):
    level: VerdictLevel
    label: str  # fixed wording, CLAUDE.md rule 4
    summary: str  # "Meets 7 of 8 criteria, 1 deal-breaker failed: Not in river floodplain"


class Sample(BaseModel):
    lat: float
    lng: float
    values: dict[str, Any]  # field key -> value (None when the status was not ok)


# ---------- Analysis flow results (frontend/src/data/analysis.ts: Result, ResultLayer) ----------

CharacteristicId = Literal["terrain", "elevation", "flood", "electricity", "water", "road", "land", "protected"]
ResultStatus = Literal["good", "look", "flag", "unknown"]
Intent = Literal["house", "extension", "agricultural"]


class _Camel(BaseModel):
    """Serialised in camelCase, as the frontend's analysis.ts names them."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class LayerLabel(_Camel):
    at: tuple[float, float]  # (lng, lat)
    kind: Literal["distance", "substation", "tag"] = "tag"
    text: str


class ResultLayer(_Camel):
    features: dict[str, Any]  # GeoJSON FeatureCollection; feature properties = LayerProps of analysis.ts
    labels: list[LayerLabel] = Field(default_factory=list)


class CharacteristicResult(_Camel):
    id: CharacteristicId
    status: ResultStatus  # "unknown" = no data; the frontend mock has only good | look | flag
    summary: str
    metric: str
    metric_caption: str
    meaning: str
    rows: list[tuple[str, str]]
    source_line: str
    # The measurements behind the numbers above, for the sources table and the "click a number" popover.
    measurements: list[Measurement] = Field(default_factory=list)
    layer: ResultLayer | None = None


class CharacteristicRequest(BaseModel):
    intent: Intent = "house"


class TeamSections(BaseModel):
    planning_legal: str = ""
    site_visit: str = ""


class Project(BaseModel):
    id: str
    name: str
    polygon: dict[str, Any]  # GeoJSON Polygon geometry, WGS84
    area_m2: float
    centroid: tuple[float, float]  # (lng, lat), inside the polygon
    preset: str = "apartment_block"
    rules: list[Rule] = Field(default_factory=list)
    measurements: dict[str, Measurement] = Field(default_factory=dict)
    checks: list[Check] = Field(default_factory=list)
    verdict: Verdict | None = None
    samples: list[Sample] = Field(default_factory=list)
    sample_spacing_m: float | None = None
    jurisdictions: list[dict[str, Any]] = Field(default_factory=list)
    intent: Intent = "house"
    results: dict[str, CharacteristicResult] = Field(default_factory=dict)  # by characteristic id
    results_verdict: Verdict | None = None
    report: dict[str, Any] | None = None
    team_sections: TeamSections = Field(default_factory=TeamSections)
    annotations: list[dict[str, Any]] = Field(default_factory=list)
    analysis_error: str | None = None
    created_at: str
    analysed_at: str | None = None


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    polygon: dict[str, Any]


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    rules: list[Rule] | None = None
    preset: str | None = None
    team_sections: TeamSections | None = None
