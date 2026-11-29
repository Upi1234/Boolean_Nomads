"""The data contract. frontend/src/data/analysis.ts and lib/api.ts mirror this file: change them in the same commit."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictFloat, StrictInt, model_validator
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
    # A team value stands in for this Locatan measurement (shown in the same popover). None otherwise.
    replaces: Measurement | None = None


class TeamValue(BaseModel):
    """A value typed in by someone using the project. Stored apart; never written over Locatan data."""

    key: str
    value: Any
    unit: str | None = None
    author: str
    note: str | None = None
    entered_at: str


class TeamValueIn(BaseModel):
    value: Any
    unit: str | None = None
    author: str = Field(min_length=1, max_length=80)
    note: str | None = Field(default=None, max_length=500)


class AreaSummary(BaseModel):
    """What the report may say about size. The drawn outline is never presented as the plot area."""

    drawn: Measurement  # outline drawn on the map, rounded to 2 significant figures
    stated: Measurement | None = None  # team.plot_area_m2: listing, deed, cadastre, surveyor
    note: str | None = None  # set when drawn and stated disagree by more than AREA_MISMATCH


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
# The frontend's house types (data/analysis.ts INTENTS) plus the earlier three, kept for saved projects.
Intent = Literal["single-family", "semi-detached", "small-block", "house", "extension", "agricultural"]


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
    # The team's criteria this card was judged by, in words, from the values actually used
    # (criteria.text). Never a planning or legal rule.
    criteria: str = ""


class CharacteristicRequest(BaseModel):
    intent: Intent = "house"


# ---------- Report charts (frontend data/reportData.ts SlopeChart, ElevationChart, distances) ----------
# Every value comes from the sample points or a cited measurement; a chart without data is None.


class SlopeClass(_Camel):
    label: str  # "0–8%"
    pct: int  # share of sample points in this class; the classes add up to 100
    color: str


class SlopeChart(_Camel):
    classes: list[SlopeClass]
    n: int  # sample points behind the shares
    source: str


class ElevationChart(_Camel):
    # (distance m along the line from the lowest to the highest sample point, height m), sorted by distance
    points: list[tuple[float, float]]
    min: float
    max: float
    length: float
    source: str


class DistanceItem(_Camel):
    label: str
    metres: float


class DistanceChart(_Camel):
    items: list[DistanceItem]  # straight-line distances
    source: str


class Charts(_Camel):
    slope: SlopeChart | None = None
    elevation: ElevationChart | None = None
    distances: DistanceChart | None = None


# A red flag on one of these is a deal-breaker unless the team picks its own list. Defaults, not law.
DEFAULT_DEALBREAKERS: list[CharacteristicId] = ["terrain", "flood", "protected"]


class Criteria(BaseModel):
    """The team's own criteria for a project: only what differs from the defaults (criteria.py).
    Thresholds are by criteria.THRESHOLDS key; dealbreakers None = the default list."""

    thresholds: dict[str, float] = Field(default_factory=dict)
    dealbreakers: list[CharacteristicId] | None = None


class CriteriaUpdate(BaseModel):
    """PUT /api/projects/{id}/criteria, a partial update. A threshold set to null goes back to its
    default; `dealbreakers: null` goes back to the default list; a field left out is kept.
    `intent`, when given, is the building type the cards are judged for from now on."""

    # Strict: true or "12" is refused, not read as a number.
    thresholds: dict[str, StrictInt | StrictFloat | None] = Field(default_factory=dict)
    dealbreakers: list[CharacteristicId] | None = None
    intent: Intent | None = None


class ResultsRequest(BaseModel):
    """The configure step's choice: `analysis.queue` and `analysis.intent` of frontend/src/store.ts."""

    ids: list[CharacteristicId] = Field(min_length=1)
    intent: Intent = "house"
    # Which characteristics the team treats as deal-breakers. None keeps the project's current list.
    dealbreakers: list[CharacteristicId] | None = None


class ResultsResponse(_Camel):
    """Every selected result in one call, plus the verdict over exactly that selection."""

    results: dict[str, CharacteristicResult]  # by characteristic id, in the order asked
    verdict: Verdict
    dealbreakers: list[CharacteristicId] = Field(default_factory=list)  # what the verdict treated as deal-breakers
    area: AreaSummary | None = None  # for the report header: drawn outline vs stated plot area
    charts: Charts | None = None  # for the report document
    # Set when Locatan did not answer at all: "No data" on the cards then means "try again", not "no data exists".
    error: str | None = None


class TeamSections(BaseModel):
    planning_legal: str = ""
    site_visit: str = ""


class Project(BaseModel):
    id: str
    name: str
    polygon: dict[str, Any]  # GeoJSON Polygon geometry, WGS84
    area_m2: float  # exact area of the drawn outline, for sampling. Show `area` instead.
    area: AreaSummary | None = None
    centroid: tuple[float, float]  # (lng, lat), inside the polygon
    # Criteria are the team's own: a new project has none. A preset fills them only when the team picks one.
    preset: str | None = None
    rules: list[Rule] = Field(default_factory=list)
    measurements: dict[str, Measurement] = Field(default_factory=dict)  # Locatan only
    team_values: dict[str, TeamValue] = Field(default_factory=dict)  # by key
    checks: list[Check] = Field(default_factory=list)
    verdict: Verdict | None = None
    samples: list[Sample] = Field(default_factory=list)
    sample_spacing_m: float | None = None
    jurisdictions: list[dict[str, Any]] = Field(default_factory=list)
    intent: Intent = "house"
    results: dict[str, CharacteristicResult] = Field(default_factory=dict)  # by characteristic id
    results_verdict: Verdict | None = None
    charts: Charts | None = None
    # The deal-breakers in use (criteria.dealbreakers, or the defaults). Kept for saved projects.
    dealbreakers: list[CharacteristicId] = Field(default_factory=lambda: list(DEFAULT_DEALBREAKERS))
    criteria: Criteria = Field(default_factory=Criteria)  # the team's overrides of the thresholds and deal-breakers
    report: dict[str, Any] | None = None
    team_sections: TeamSections = Field(default_factory=TeamSections)
    annotations: list[dict[str, Any]] = Field(default_factory=list)
    analysis_error: str | None = None
    created_at: str
    analysed_at: str | None = None

    @model_validator(mode="after")
    def _keep_old_dealbreakers(self) -> "Project":
        # Saved before Project.criteria: a custom deal-breaker list becomes the team's criteria.
        if self.criteria.dealbreakers is None and list(self.dealbreakers) != list(DEFAULT_DEALBREAKERS):
            self.criteria.dealbreakers = list(self.dealbreakers)
        return self


class ProjectCreate(BaseModel):
    """Either `polygon` (GeoJSON Polygon or Feature) or `vertices`, the frontend's `analysis.vertices`:
    [lng, lat] corners, ring not closed. The drawn plot has no name in the frontend, hence the default."""

    name: str = Field(default="Untitled plot", min_length=1, max_length=120)
    polygon: dict[str, Any] | None = None
    vertices: list[tuple[float, float]] | None = None

    @model_validator(mode="after")
    def _one_shape(self) -> "ProjectCreate":
        if self.polygon is not None and self.vertices is not None:
            raise ValueError("Give a polygon or vertices, not both")
        if self.polygon is None:
            if not self.vertices or len(self.vertices) < 3:
                raise ValueError("Give a polygon, or at least three vertices")
            ring = [list(v) for v in self.vertices]
            if ring[0] != ring[-1]:
                ring.append(ring[0])
            self.polygon = {"type": "Polygon", "coordinates": [ring]}
        return self


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    rules: list[Rule] | None = None
    preset: str | None = None
    team_sections: TeamSections | None = None
