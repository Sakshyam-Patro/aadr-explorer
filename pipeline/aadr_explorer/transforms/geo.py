"""Geography standardization.

- Standardize ``Political Entity`` (143 distinct AADR spellings) to ISO-3166
  alpha-3, then attach UN M49 region / sub-region from a committed reference table
  (``data/iso3166_regions.csv``).
- Backfill missing coordinates from the curated ``missing_lat_lon_v62.csv``
  (reused from MYangLab/aadr-visualizer, by locality), flag what's backfilled, and
  NEVER drop rows with missing/unmatched geography — they go to the geo audit.
"""

from __future__ import annotations

import csv
import functools

import polars as pl
import pycountry

from ..paths import ISO_REGIONS_CSV, PKG_DATA_DIR

# AADR political-entity spellings that pycountry resolves wrongly or not at all.
# Value is an ISO alpha-3, or None for non-ISO / genuinely ambiguous entities
# (those stay null and surface in the geo audit — never silently coerced).
POLITICAL_ENTITY_OVERRIDES: dict[str, str | None] = {
    "USA": "USA",
    "United Kingdom": "GBR",
    "Russia": "RUS",
    "Turkey": "TUR",
    "Czechia": "CZE",
    "Taiwan": "TWN",
    "South Korea": "KOR",
    "Vietnam": "VNM",
    "Iran": "IRN",
    "Syria": "SYR",
    "Laos": "LAO",
    "Brunei": "BRN",
    "Bolivia": "BOL",
    "Venezuela": "VEN",
    "Tanzania": "TZA",
    "Moldova": "MDA",
    "Congo": "COG",
    "DR Congo": "COD",
    "Federated States of Micronesia": "FSM",
    "The Netherlands": "NLD",
    "Faroes": "FRO",
    "Greenland": "GRL",
    "Gibraltar": "GIB",
    "Puerto Rico": "PRI",
    "Guadeloupe": "GLP",
    "French Polynesia": "PYF",
    "Curacao": "CUW",
    "St. Helena": "SHN",
    "St. Lucia": "LCA",
    "Canary Islands": "ESP",
    "Western Sahara (Morocco)": "ESH",
    "Abkhazia": "GEO",  # internationally recognized as part of Georgia
    "Crimea": "UKR",  # internationally recognized as part of Ukraine
    "North Macedonia": "MKD",
    "Bosnia and Herzegovina": "BIH",
    # Non-ISO / ambiguous -> stay null (flagged in geo audit):
    "Channel Islands": None,
    "Botswana or Namibia": None,
    "..": None,
    "": None,
}


@functools.lru_cache(maxsize=1)
def _iso_region_table() -> dict[str, dict[str, str | None]]:
    """alpha-3 -> {name, region, subregion} from the committed reference CSV."""
    table: dict[str, dict[str, str | None]] = {}
    with open(ISO_REGIONS_CSV, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            a3 = row["alpha-3"].strip()
            if a3:
                table[a3] = {
                    "country_name": row["name"].strip() or None,
                    "region": (row["region"].strip() or None),
                    "subregion": (row["sub-region"].strip() or None),
                }
    return table


@functools.lru_cache(maxsize=512)
def to_iso3(name: str | None) -> str | None:
    """Resolve a political-entity string to ISO-3166 alpha-3 (or None)."""
    if name is None:
        return None
    n = name.strip()
    if not n:
        return None
    if n in POLITICAL_ENTITY_OVERRIDES:
        return POLITICAL_ENTITY_OVERRIDES[n]
    try:
        return pycountry.countries.lookup(n).alpha_3
    except LookupError:
        pass
    try:
        matches = pycountry.countries.search_fuzzy(n)
        if matches:
            return matches[0].alpha_3
    except LookupError:
        pass
    return None


@functools.lru_cache(maxsize=1)
def _coord_backfill() -> dict[str, tuple[float, float]]:
    """locality -> (lat, lon) curated backfill from missing_lat_lon_v62.csv."""
    path = PKG_DATA_DIR / "missing_lat_lon_v62.csv"
    out: dict[str, tuple[float, float]] = {}
    if not path.exists():
        return out
    with open(path, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            loc = (row.get("locality") or "").strip()
            try:
                lat = float(row["GISLat"])
                lon = float(row["GISLon"])
            except (KeyError, ValueError, TypeError):
                continue
            if loc:
                out[loc] = (lat, lon)
    return out


def add_geo_columns(df: pl.DataFrame) -> pl.DataFrame:
    """Add iso_a3 / country_name / region / subregion + coordinate backfill flag."""
    # 1) political_entity -> iso_a3 (compute over distinct values, then join)
    entities = [e for e in df["political_entity"].unique().to_list() if e is not None]
    entity_map = pl.DataFrame(
        {
            "political_entity": entities,
            "iso_a3": [to_iso3(e) for e in entities],
        },
        schema={"political_entity": pl.Utf8, "iso_a3": pl.Utf8},
    )

    # 2) iso_a3 -> region table
    table = _iso_region_table()
    iso_region = pl.DataFrame(
        {
            "iso_a3": list(table.keys()),
            "country_name": [v["country_name"] for v in table.values()],
            "region": [v["region"] for v in table.values()],
            "subregion": [v["subregion"] for v in table.values()],
        },
        schema={
            "iso_a3": pl.Utf8,
            "country_name": pl.Utf8,
            "region": pl.Utf8,
            "subregion": pl.Utf8,
        },
    )

    # 3) locality -> coordinate backfill
    bf = _coord_backfill()
    backfill = pl.DataFrame(
        {
            "locality": list(bf.keys()),
            "bf_lat": [v[0] for v in bf.values()],
            "bf_lon": [v[1] for v in bf.values()],
        },
        schema={"locality": pl.Utf8, "bf_lat": pl.Float64, "bf_lon": pl.Float64},
    )

    out = (
        df.join(entity_map, on="political_entity", how="left")
        .join(iso_region, on="iso_a3", how="left")
        .join(backfill, on="locality", how="left")
    )
    out = out.with_columns(
        coord_backfilled=(pl.col("lat").is_null() & pl.col("bf_lat").is_not_null()),
        lat=pl.coalesce([pl.col("lat"), pl.col("bf_lat")]),
        lon=pl.coalesce([pl.col("lon"), pl.col("bf_lon")]),
    ).drop(["bf_lat", "bf_lon"])
    return out
