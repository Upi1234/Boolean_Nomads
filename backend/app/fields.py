"""Which Locatan fields the report uses, where they are fetched and how samples are combined.

Keys and groupings come from docs/locatan-fields.md and docs/REPORT_SPEC.md ("Fetching").
Never add a key here that is not in docs/locatan-fields.md.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Where = Literal["sample", "centroid", "slow"]
Grain = Literal["point", "municipality", "census_tract"]
# How sample values become one plot value (REPORT_SPEC "Aggregating S keys").
Agg = Literal["range", "max", "min", "any", "worst", "mode", "distinct"]


@dataclass(frozen=True)
class Field:
    key: str
    label: str
    section: int  # report section, REPORT_SPEC numbering
    where: Where = "centroid"
    grain: Grain = "point"
    agg: Agg | None = None  # only for where == "sample"


# Order of severity for class fields, from best to worst.
CLASS_ORDER: dict[str, list[str]] = {
    "flood_zone": ["low", "medium", "high"],
    "wildfire_static_risk_class": ["low", "moderate", "high", "very_high"],
}

M, T = "municipality", "census_tract"

FIELDS: list[Field] = [
    # 1 Site identification
    Field("municipality", "Municipality", 1),
    Field("comarca", "Comarca", 1),
    # 3 Topography
    Field("elevation_m", "Elevation", 3, "sample", agg="range"),
    Field("slope_deg", "Slope", 3, "sample", agg="max"),
    Field("aspect_cardinal", "Aspect", 3, "sample", agg="mode"),
    # 4 Ground and soil (slow upstream, often fails)
    Field("soil_texture_class", "Soil texture", 4, "slow"),
    Field("bedrock_depth_m", "Depth to bedrock", 4, "slow"),
    # 5 Climate
    Field("temp_avg_c", "Mean temperature", 5, grain=M),
    Field("rainfall_mm_year", "Rainfall", 5, grain=M),
    Field("solar_mj_m2_year", "Solar radiation", 5, grain=M),
    Field("mean_wind_speed_100m_ms", "Wind speed at 100 m", 5),
    # 6 Natural hazards
    Field("within_floodplain_jrc", "In river floodplain", 6, "sample", agg="any"),
    Field("flood_zone", "Flood zone (MITECO)", 6, "sample", agg="worst"),
    Field("flood_depth_10y_m", "Flood depth, 10-year", 6, "sample", agg="max"),
    Field("flood_depth_100y_m", "Flood depth, 100-year", 6, "sample", agg="max"),
    Field("flood_depth_500y_m", "Flood depth, 500-year", 6, "sample", agg="max"),
    Field("flood_depth_100y_jrc_m", "Flood depth, 100-year (JRC)", 6, "sample", agg="max"),
    Field("flood_cell_distance_100y_jrc_m", "Nearest flooded ground, 100-year", 6, "sample", agg="min"),
    Field("water_distance_m", "Distance to river or lake", 6, "sample", agg="min"),
    Field("wildfire_static_risk_class", "Wildfire risk", 6, "sample", agg="worst"),
    Field("wildfire_burned_since_1986", "Burned since 1986", 6),
    Field("wildfire_high_risk_municipality", "High wildfire risk municipality", 6, grain=M),
    Field("seismic_pga_g", "Seismic peak ground acceleration", 6),
    Field("seismic_intensity", "Seismic intensity", 6),
    Field("landslide_hazard_class", "Landslide hazard", 6),
    Field("ground_hazard_class", "Ground hazard", 6),
    Field("distance_to_nearest_seveso_m", "Nearest Seveso site", 6),
    Field("nearest_seveso_name", "Nearest Seveso site name", 6),
    Field("nearest_seveso_tier", "Nearest Seveso site tier", 6),
    # 7 Environment
    Field("land_cover_class", "Land cover", 7, "sample", agg="distinct"),
    Field("land_use_class", "Land use", 7, "sample", agg="distinct"),
    Field("tree_cover_pct", "Tree cover", 7, "slow"),
    Field("intersects_natura2000", "Inside Natura 2000", 7, "sample", agg="any"),
    Field("nearest_natura2000_distance_m", "Nearest Natura 2000 site", 7),
    Field("nearest_natura2000_site_name", "Nearest Natura 2000 site name", 7),
    Field("nearest_natura2000_site_type", "Nearest Natura 2000 site type", 7),
    Field("intersects_protected_area", "Inside a protected area", 7, "slow"),
    Field("protected_area_name", "Protected area name", 7, "slow"),
    # 8 Utilities and energy
    Field("nearest_substation_distance_m", "Nearest substation", 8),
    Field("grid_capacity_available_mw", "Grid capacity at nearest node", 8),
    Field("grid_capacity_substation_name", "Grid node", 8),
    Field("grid_capacity_node_distance_m", "Distance to grid node", 8),
    Field("nearest_hv_line_distance_m", "Nearest high-voltage line", 8),
    Field("nearest_hv_line_voltage_kv", "High-voltage line voltage", 8),
    # 9 Access and surroundings
    Field("nearest_major_road_distance_m", "Nearest major road", 9),
    Field("nearest_major_road_name", "Nearest major road name", 9),
    Field("nearest_rail_line_distance_m", "Nearest railway line", 9),
    Field("nearest_airport_distance_m", "Nearest airport", 9),
    Field("nearest_airport_name", "Nearest airport name", 9),
    Field("nearest_school_distance_m", "Nearest school", 9),
    Field("nearest_school_name", "Nearest school name", 9),
    Field("nearest_pharmacy_distance_m", "Nearest pharmacy", 9),
    Field("nearest_pharmacy_name", "Nearest pharmacy name", 9),
    Field("nearest_grocery_store_distance_m", "Nearest grocery store", 9),
    Field("nearest_grocery_store_name", "Nearest grocery store name", 9),
    Field("nearest_fire_station_distance_m", "Nearest fire station", 9),
    Field("nearest_fire_station_name", "Nearest fire station name", 9),
    Field("nearest_shopping_centre_distance_m", "Nearest shopping centre", 9),
    Field("nearest_shopping_centre_name", "Nearest shopping centre name", 9),
    Field("poi_count_1km", "Shops and services within 1 km", 9),
    # 10 Socio-economic and market
    Field("population", "Population", 10, grain=M),
    Field("population_density_km2", "Population density", 10, grain=M),
    Field("mean_age_years", "Mean age", 10, grain=M),
    Field("foreign_born_pct", "Foreign-born residents", 10, grain=T),
    Field("net_income_per_household_eur", "Net income per household", 10, grain=T),
    Field("unemployment_rate_pct", "Unemployment rate", 10, grain=M),
    Field("at_risk_of_poverty_pct", "At risk of poverty", 10, grain=T),
    Field("sale_price_mean_eur_m2", "Mean sale price", 10, grain=M),
    Field("rent_eur_month", "Mean rent", 10, grain=M),
    Field("declared_rent_reference", "Declared rents (SERPAVI)", 10, grain=T),
    Field("rented_dwellings_pct", "Rented dwellings", 10, grain=T),
    Field("dwellings_started_year", "Dwellings started per year", 10, grain=M),
    Field("stock_built_last_20y_pct", "Stock built in the last 20 years", 10, grain=M),
]

BY_KEY: dict[str, Field] = {f.key: f for f in FIELDS}


# ---------- Team values: fields Locatan never returns (REPORT_SPEC "Team values") ----------


@dataclass(frozen=True)
class TeamField:
    key: str
    label: str
    section: int
    input: Literal["choice", "number", "text"]
    unit: str | None = None
    choices: tuple[str, ...] = ()


_CONNECTION = ("at_the_plot", "nearby", "none")

TEAM_FIELDS: list[TeamField] = [
    # Stated by the listing, the deed, the cadastre or a surveyor: never the drawn outline.
    TeamField("team.plot_area_m2", "Plot area", 1, "number", "m2"),
    TeamField("team.planning_class", "Planning class", 2, "choice", choices=("urban", "developable", "rural", "other")),
    TeamField("team.permitted_use", "Permitted use", 2, "text"),
    TeamField("team.max_height_m", "Maximum height", 2, "number", "m"),
    TeamField("team.setback_m", "Setback", 2, "number", "m"),
    TeamField("team.water_connection", "Water connection", 8, "choice", choices=_CONNECTION),
    TeamField("team.sewer_connection", "Sewer connection", 8, "choice", choices=_CONNECTION),
    TeamField("team.gas_connection", "Gas connection", 8, "choice", choices=_CONNECTION),
    TeamField("team.road_access", "Road access to the plot", 9, "choice", choices=("paved", "unpaved", "none")),
]
TEAM_BY_KEY: dict[str, TeamField] = {f.key: f for f in TEAM_FIELDS}
SAMPLE_KEYS = [f.key for f in FIELDS if f.where == "sample"]
CENTROID_KEYS = [f.key for f in FIELDS if f.where == "centroid"]
SLOW_KEYS = [f.key for f in FIELDS if f.where == "slow"]

MAX_FIELDS_PER_CALL = 50
MAX_LOCATIONS_PER_BATCH = 25


def chunks(keys: list[str], size: int = MAX_FIELDS_PER_CALL) -> list[list[str]]:
    return [keys[i : i + size] for i in range(0, len(keys), size)]
