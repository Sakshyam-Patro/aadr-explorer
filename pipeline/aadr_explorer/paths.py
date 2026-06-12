"""Filesystem layout for the pipeline. All paths derive from the package location
so the pipeline is location-independent (works from any checkout)."""

from __future__ import annotations

from pathlib import Path

PKG_DIR = Path(__file__).resolve().parent  # .../pipeline/aadr_explorer
PIPELINE_DIR = PKG_DIR.parent  # .../pipeline
REPO_ROOT = PIPELINE_DIR.parent  # .../aadr-explorer

DATA_DIR = PIPELINE_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
INTERMEDIATE_DIR = DATA_DIR / "intermediate"
PUBLISHED_DIR = DATA_DIR / "published"
PINNED_DIR = DATA_DIR / "pinned"
PINNED_MANIFEST = PINNED_DIR / "manifest.json"

PKG_DATA_DIR = PKG_DIR / "data"
ISO_REGIONS_CSV = PKG_DATA_DIR / "iso3166_regions.csv"

FIXTURES_DIR = PIPELINE_DIR / "fixtures"
SAMPLE_ANNO = FIXTURES_DIR / "sample.anno"

# Web app artifacts (committed so the deployed app is self-contained).
WEB_PUBLIC_DATA = REPO_ROOT / "web" / "public" / "data"

# Intermediate / published artifact filenames
PARSED_PARQUET = INTERMEDIATE_DIR / "parsed_anno.parquet"
CLEANED_PARQUET = PUBLISHED_DIR / "individuals.parquet"
DROPPED_PARQUET = PUBLISHED_DIR / "dropped_versions.parquet"
GEO_AUDIT_PARQUET = PUBLISHED_DIR / "geo_audit.parquet"
DUCKDB_FILE = PUBLISHED_DIR / "aadr.duckdb"
WEB_PARQUET = WEB_PUBLIC_DATA / "aadr_v62.parquet"
WEB_STATS_JSON = WEB_PUBLIC_DATA / "pipeline_stats.json"


def ensure_dirs() -> None:
    for d in (RAW_DIR, INTERMEDIATE_DIR, PUBLISHED_DIR, PINNED_DIR, WEB_PUBLIC_DATA):
        d.mkdir(parents=True, exist_ok=True)
