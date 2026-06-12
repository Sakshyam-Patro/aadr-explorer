"""The versioned data contract for the cleaned analytical store.

A Pandera (polars engine) ``DataFrameModel`` in **strict** mode: the cleaned frame
must contain exactly these columns, with these types, nullability, ranges, and
enums. It is enforced three ways: (1) a Dagster asset check on the real data,
(2) a CI pytest on the committed fixture, (3) documentation (rendered into the
in-app Pipeline page from ``CONTRACT_SPEC``).
"""

from __future__ import annotations

import pandera.polars as pa

from .transforms.qc import QC_BUCKETS, SEX_VALUES

PROVENANCE_VALUES = ["radiocarbon", "context"]
ISO_A3_REGEX = r"^[A-Z]{3}$"


class IndividualsContract(pa.DataFrameModel):
    """One validated row per ancient/present-day individual (deduped by Master ID)."""

    # identity
    genetic_id: str = pa.Field(nullable=False)
    master_key: str = pa.Field(nullable=False, unique=True)
    master_id: str = pa.Field(nullable=True)

    # provenance / publication
    publication: str = pa.Field(nullable=True)
    doi: str = pa.Field(nullable=True)
    repository: str = pa.Field(nullable=True)

    # population / culture (interpretation layer parsed from group_id)
    group_id: str = pa.Field(nullable=False)
    population_label: str = pa.Field(nullable=True)
    culture: str = pa.Field(nullable=True)
    period: str = pa.Field(nullable=True)

    # geography
    locality: str = pa.Field(nullable=True)
    political_entity: str = pa.Field(nullable=True)
    iso_a3: str = pa.Field(nullable=True, str_matches=ISO_A3_REGEX)
    country_name: str = pa.Field(nullable=True)
    region: str = pa.Field(nullable=True)
    subregion: str = pa.Field(nullable=True)
    lat: float = pa.Field(nullable=True, ge=-90, le=90)
    lon: float = pa.Field(nullable=True, ge=-180, le=180)
    coord_backfilled: bool = pa.Field(nullable=False)

    # dating
    date_bp: float = pa.Field(nullable=False, ge=0)
    date_sd_bp: float = pa.Field(nullable=True, ge=0)
    year_ce: int = pa.Field(nullable=False, le=1950)
    full_date: str = pa.Field(nullable=True)
    date_provenance: str = pa.Field(nullable=False, isin=PROVENANCE_VALUES)
    date_method: str = pa.Field(nullable=True)

    # genetics
    n_snps_1240k: int = pa.Field(nullable=True, ge=0)
    n_snps_ho: int = pa.Field(nullable=True, ge=0)
    molecular_sex: str = pa.Field(nullable=False, isin=SEX_VALUES)
    y_hap_terminal: str = pa.Field(nullable=True)
    y_hap_isogg: str = pa.Field(nullable=True)
    y_hap_manual: str = pa.Field(nullable=True)
    mt_hap: str = pa.Field(nullable=True)

    # quality control
    assessment: str = pa.Field(nullable=True)
    assessment_warning: str = pa.Field(nullable=True)
    qc_bucket: str = pa.Field(nullable=False, isin=QC_BUCKETS)
    is_outlier: bool = pa.Field(nullable=False)

    # flags / misc
    is_present_day: bool = pa.Field(nullable=False)
    data_type: str = pa.Field(nullable=True)
    year_published: int = pa.Field(nullable=True)

    class Config:
        strict = True
        coerce = True


# Ordered list of columns the cleaned store must contain (matches the model).
CONTRACT_COLUMNS: list[str] = list(IndividualsContract.to_schema().columns.keys())

# Human-readable spec for docs / the in-app Pipeline page.
CONTRACT_SPEC: list[dict] = [
    {"column": "genetic_id", "type": "str", "nullable": False, "checks": "primary AADR Genetic ID"},
    {"column": "master_key", "type": "str", "nullable": False, "checks": "UNIQUE (dedup key)"},
    {"column": "master_id", "type": "str", "nullable": True, "checks": "original Master ID"},
    {"column": "year_ce", "type": "int", "nullable": False, "checks": "<= 1950 (1950 - BP)"},
    {"column": "date_bp", "type": "float", "nullable": False, "checks": ">= 0"},
    {
        "column": "date_provenance",
        "type": "str",
        "nullable": False,
        "checks": "in {radiocarbon, context}",
    },
    {"column": "lat", "type": "float", "nullable": True, "checks": "in [-90, 90]"},
    {"column": "lon", "type": "float", "nullable": True, "checks": "in [-180, 180]"},
    {"column": "iso_a3", "type": "str", "nullable": True, "checks": "matches ^[A-Z]{3}$"},
    {"column": "molecular_sex", "type": "str", "nullable": False, "checks": "in {M, F, U}"},
    {
        "column": "qc_bucket",
        "type": "str",
        "nullable": False,
        "checks": "in {PASS, QUESTIONABLE, CRITICAL, OTHER}",
    },
    {"column": "n_snps_1240k", "type": "int", "nullable": True, "checks": ">= 0"},
    {
        "column": "culture",
        "type": "str",
        "nullable": True,
        "checks": "parsed from group_id (interpretive)",
    },
    {
        "column": "is_present_day",
        "type": "bool",
        "nullable": False,
        "checks": "BP==0 & Full Date=='present'",
    },
]
