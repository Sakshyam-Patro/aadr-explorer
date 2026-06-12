"""Publish the cleaned store: a DuckDB database (spatial best-effort), the compact
web Parquet the browser loads, and a stats JSON that powers the Pipeline page."""

from __future__ import annotations

import json
from pathlib import Path

import duckdb
import polars as pl

from .contracts import CONTRACT_SPEC


def build_duckdb(cleaned_parquet: Path, duckdb_path: Path) -> dict:
    """Create a DuckDB database with an ``individuals`` table from the cleaned Parquet.

    Attempts the spatial extension to add an ``ST_Point(lon, lat)`` geometry column;
    degrades gracefully (logs via the return value) if the extension can't be
    fetched offline, so CI/fixture runs never block on network.
    """
    if duckdb_path.exists():
        duckdb_path.unlink()
    con = duckdb.connect(str(duckdb_path))
    con.execute(
        "CREATE OR REPLACE TABLE individuals AS SELECT * FROM read_parquet(?)",
        [str(cleaned_parquet)],
    )
    (n_rows,) = con.execute("SELECT count(*) FROM individuals").fetchone()

    spatial_ok = False
    try:
        con.execute("INSTALL spatial; LOAD spatial;")
        con.execute("ALTER TABLE individuals ADD COLUMN geom GEOMETRY;")
        con.execute(
            "UPDATE individuals SET geom = ST_Point(lon, lat) "
            "WHERE lon IS NOT NULL AND lat IS NOT NULL"
        )
        (n_geom,) = con.execute(
            "SELECT count(*) FROM individuals WHERE geom IS NOT NULL"
        ).fetchone()
        spatial_ok = True
    except Exception:  # noqa: BLE001 - extension fetch can fail offline; that's acceptable
        n_geom = 0
    con.close()
    return {"rows": int(n_rows), "spatial": spatial_ok, "geom_points": int(n_geom)}


def export_web_parquet(cleaned: pl.DataFrame, web_parquet: Path) -> int:
    """Write the (compact) deduped individuals Parquet the web app loads in-browser."""
    web_parquet.parent.mkdir(parents=True, exist_ok=True)
    cleaned.write_parquet(web_parquet, compression="zstd")
    return cleaned.height


def compute_stats(
    cleaned: pl.DataFrame,
    dropped: pl.DataFrame,
    parsed_rows: int,
    release: dict,
    duckdb_info: dict,
) -> dict:
    ancient = cleaned.filter(~pl.col("is_present_day"))
    present = cleaned.filter(pl.col("is_present_day"))
    # sort for a deterministic, reproducible stats artifact (group_by order is not stable)
    qc_counts = {
        row["qc_bucket"]: row["len"]
        for row in cleaned.group_by("qc_bucket").len().sort("qc_bucket").iter_rows(named=True)
    }
    yrs = ancient.select(pl.col("year_ce").min().alias("mn"), pl.col("year_ce").max().alias("mx"))
    mn, mx = yrs["mn"][0], yrs["mx"][0]
    return {
        "release": release.get("key", release.get("aadr_version")),
        "aadr_release_date": release.get("aadr_release_date"),
        "source": {
            "dataverse_doi": release.get("dataverse_doi"),
            "dataverse_file_id": release.get("dataverse_file_id"),
            "sha256": release.get("sha256"),
            "size_bytes": release.get("size_bytes"),
            "primary_url": release.get("primary_url"),
        },
        "counts": {
            "raw_data_rows": parsed_rows,
            "deduped_individuals": cleaned.height,
            "dropped_duplicate_versions": dropped.height,
            "ancient_individuals": ancient.height,
            "present_day_individuals": present.height,
            "by_qc": qc_counts,
            "flagged_outliers": int(cleaned.filter(pl.col("is_outlier")).height),
            "coords_present": int(cleaned.filter(pl.col("lat").is_not_null()).height),
            "coords_missing": int(cleaned.filter(pl.col("lat").is_null()).height),
            "coords_backfilled": int(cleaned.filter(pl.col("coord_backfilled")).height),
            "iso_mapped": int(cleaned.filter(pl.col("iso_a3").is_not_null()).height),
            "iso_unmapped": int(cleaned.filter(pl.col("iso_a3").is_null()).height),
        },
        "geography": {
            "distinct_countries": int(cleaned["iso_a3"].drop_nulls().n_unique()),
            "distinct_regions": int(cleaned["region"].drop_nulls().n_unique()),
        },
        "time_span_ce": {
            "min": int(mn) if mn is not None else None,
            "max": int(mx) if mx is not None else None,
        },
        "duckdb": duckdb_info,
        "contract": CONTRACT_SPEC,
    }


def write_stats(stats: dict, stats_json: Path) -> None:
    stats_json.parent.mkdir(parents=True, exist_ok=True)
    with open(stats_json, "w", encoding="utf-8") as fh:
        json.dump(stats, fh, indent=2, ensure_ascii=False)
