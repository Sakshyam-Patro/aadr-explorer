"""Dagster assets + asset checks for the AADR pipeline.

Lineage: raw_anno -> parsed_anno -> cleaned_individuals -> {dropped_versions,
geo_audit, analytical_store, web_export}. Every asset is version-partitioned
(StaticPartitionsDefinition over pinned AADR releases) and carries >= 1 asset
check. Idempotency comes from the checksum-gated download + deterministic
transforms. Assets write artifacts to fixed paths and return rich metadata for
the lineage UI; downstream assets re-derive paths from the pinned manifest, so
they stay decoupled.

NOTE: this module deliberately does NOT use ``from __future__ import annotations``
because Dagster 1.13 inspects the runtime type of the ``context`` parameter, which
PEP 563 stringization would break.
"""

import polars as pl
from dagster import (
    AssetCheckResult,
    AssetCheckSeverity,
    AssetExecutionContext,
    MaterializeResult,
    MetadataValue,
    StaticPartitionsDefinition,
    asset,
    asset_check,
)

from .. import clean as cl
from .. import download as dl
from .. import parse as pa
from .. import paths
from .. import publish as pub
from ..columns import ANNO_COLUMNS_V62, reconcile_header
from ..contracts import IndividualsContract

_manifest = dl.load_manifest()
release_partitions = StaticPartitionsDefinition(list(_manifest["releases"].keys()))


def _release(context: AssetExecutionContext) -> dict:
    return dl.resolve_release(context.partition_key)


# --------------------------------------------------------------------------- #
# Assets
# --------------------------------------------------------------------------- #
@asset(partitions_def=release_partitions, group_name="ingest", kinds={"python"})
def raw_anno(context: AssetExecutionContext) -> MaterializeResult:
    """Download (checksum-gated, idempotent) the pinned AADR .anno metadata file."""
    release = _release(context)
    path = dl.download_anno(release)
    digest = dl.sha256_of(path)
    return MaterializeResult(
        metadata={
            "path": str(path),
            "filename": release["filename"],
            "dataverse_file_id": release["dataverse_file_id"],
            "size_bytes": path.stat().st_size,
            "sha256": digest,
            "checksum_ok": MetadataValue.bool(digest == release["sha256"]),
            "source": MetadataValue.url(release["primary_url"]),
        }
    )


@asset(partitions_def=release_partitions, deps=[raw_anno], group_name="ingest", kinds={"polars"})
def parsed_anno(context: AssetExecutionContext) -> MaterializeResult:
    """Parse the TSV; reconcile the live header vs the pinned 42-column contract."""
    release = _release(context)
    path = paths.RAW_DIR / release["filename"]
    df = pa.parse_anno(path)  # raises on header drift
    paths.INTERMEDIATE_DIR.mkdir(parents=True, exist_ok=True)
    df.write_parquet(paths.PARSED_PARQUET)
    return MaterializeResult(
        metadata={"rows": df.height, "columns": df.width, "out": str(paths.PARSED_PARQUET)}
    )


@asset(
    partitions_def=release_partitions, deps=[parsed_anno], group_name="transform", kinds={"polars"}
)
def cleaned_individuals(context: AssetExecutionContext) -> MaterializeResult:
    """Derive, geo-standardize, parse culture/QC, and dedup to one row per Master ID."""
    parsed = pl.read_parquet(paths.PARSED_PARQUET)
    cleaned = cl.clean_individuals(parsed)
    paths.PUBLISHED_DIR.mkdir(parents=True, exist_ok=True)
    cleaned.write_parquet(paths.CLEANED_PARQUET)
    ancient = cleaned.filter(~pl.col("is_present_day")).height
    return MaterializeResult(
        metadata={
            "deduped_individuals": cleaned.height,
            "ancient_individuals": ancient,
            "present_day_individuals": cleaned.height - ancient,
            "columns": cleaned.width,
            "out": str(paths.CLEANED_PARQUET),
        }
    )


@asset(
    partitions_def=release_partitions,
    deps=[parsed_anno, cleaned_individuals],
    group_name="transform",
    kinds={"polars"},
)
def dropped_versions(context: AssetExecutionContext) -> MaterializeResult:
    """Traceable audit: every dropped duplicate Genetic ID + the winner it deferred to."""
    parsed = pl.read_parquet(paths.PARSED_PARQUET)
    cleaned = pl.read_parquet(paths.CLEANED_PARQUET)
    dropped = cl.compute_dropped(parsed, cleaned)
    dropped.write_parquet(paths.DROPPED_PARQUET)
    return MaterializeResult(
        metadata={"dropped_versions": dropped.height, "out": str(paths.DROPPED_PARQUET)}
    )


@asset(
    partitions_def=release_partitions,
    deps=[cleaned_individuals],
    group_name="transform",
    kinds={"polars"},
)
def geo_audit(context: AssetExecutionContext) -> MaterializeResult:
    """Rows with missing coordinates or unmapped ISO — surfaced, never dropped."""
    cleaned = pl.read_parquet(paths.CLEANED_PARQUET)
    audit = cleaned.filter(pl.col("lat").is_null() | pl.col("iso_a3").is_null()).select(
        "genetic_id",
        "master_key",
        "group_id",
        "locality",
        "political_entity",
        "iso_a3",
        "lat",
        "lon",
        "coord_backfilled",
    )
    audit.write_parquet(paths.GEO_AUDIT_PARQUET)
    return MaterializeResult(
        metadata={
            "rows_missing_coords_or_iso": audit.height,
            "missing_coords": cleaned.filter(pl.col("lat").is_null()).height,
            "unmapped_iso": cleaned.filter(pl.col("iso_a3").is_null()).height,
            "coords_backfilled": cleaned.filter(pl.col("coord_backfilled")).height,
            "out": str(paths.GEO_AUDIT_PARQUET),
        }
    )


@asset(
    partitions_def=release_partitions,
    deps=[cleaned_individuals],
    group_name="publish",
    kinds={"duckdb"},
)
def analytical_store(context: AssetExecutionContext) -> MaterializeResult:
    """Build the DuckDB analytical store (spatial geometry best-effort)."""
    info = pub.build_duckdb(paths.CLEANED_PARQUET, paths.DUCKDB_FILE)
    return MaterializeResult(
        metadata={
            "duckdb_file": str(paths.DUCKDB_FILE),
            "rows": info["rows"],
            "spatial_extension": MetadataValue.bool(info["spatial"]),
            "geom_points": info["geom_points"],
        }
    )


@asset(
    partitions_def=release_partitions,
    deps=[cleaned_individuals, dropped_versions, analytical_store],
    group_name="publish",
    kinds={"parquet"},
)
def web_export(context: AssetExecutionContext) -> MaterializeResult:
    """Publish the compact web Parquet + pipeline_stats.json the front end consumes."""
    cleaned = pl.read_parquet(paths.CLEANED_PARQUET)
    dropped = pl.read_parquet(paths.DROPPED_PARQUET)
    parsed_rows = pl.read_parquet(paths.PARSED_PARQUET).height
    release = _release(context)

    n = pub.export_web_parquet(cleaned, paths.WEB_PARQUET)
    stats = pub.compute_stats(
        cleaned, dropped, parsed_rows, release, {"file": paths.DUCKDB_FILE.name}
    )
    pub.write_stats(stats, paths.WEB_STATS_JSON)
    return MaterializeResult(
        metadata={
            "web_parquet": str(paths.WEB_PARQUET),
            "rows": n,
            "stats_json": str(paths.WEB_STATS_JSON),
            "counts": MetadataValue.json(stats["counts"]),
        }
    )


# --------------------------------------------------------------------------- #
# Asset checks (>= 1 per asset). Single pinned partition -> fixed artifact paths,
# so checks resolve the default release and read the produced files directly.
# --------------------------------------------------------------------------- #
def _default_release() -> dict:
    return dl.resolve_release(None)


@asset_check(
    asset=raw_anno,
    blocking=True,
    description="Local file exists and SHA-256 matches the pinned manifest.",
)
def check_raw_checksum() -> AssetCheckResult:
    release = _default_release()
    path = paths.RAW_DIR / release["filename"]
    if not path.exists():
        return AssetCheckResult(passed=False, metadata={"reason": "raw file missing"})
    digest = dl.sha256_of(path)
    ok = digest == release["sha256"]
    return AssetCheckResult(
        passed=ok,
        severity=AssetCheckSeverity.ERROR,
        metadata={
            "sha256": digest,
            "expected": release["sha256"],
            "size_bytes": path.stat().st_size,
        },
    )


@asset_check(
    asset=parsed_anno,
    blocking=True,
    description="42 columns, rows > 0, live header reconciles with pinned v62 contract.",
)
def check_parsed_header() -> AssetCheckResult:
    release = _default_release()
    raw_path = paths.RAW_DIR / release["filename"]
    with open(raw_path, encoding="utf-8") as fh:
        live_header = fh.readline().rstrip("\n").split("\t")
    diff = reconcile_header(live_header)
    df = pl.read_parquet(paths.PARSED_PARQUET)
    passed = diff["ok"] and df.height > 0 and df.width == len(ANNO_COLUMNS_V62)
    return AssetCheckResult(
        passed=passed,
        metadata={
            "header_ok": MetadataValue.bool(diff["ok"]),
            "n_columns": df.width,
            "rows": df.height,
            "missing": str(diff["missing"][:3]),
            "unexpected": str(diff["unexpected"][:3]),
        },
    )


@asset_check(
    asset=cleaned_individuals,
    blocking=True,
    description="Pandera data contract (strict) passes on the cleaned store.",
)
def check_contract() -> AssetCheckResult:
    import pandera.errors as pae

    df = pl.read_parquet(paths.CLEANED_PARQUET)
    try:
        IndividualsContract.validate(df, lazy=True)
        return AssetCheckResult(passed=True, metadata={"rows": df.height, "columns": df.width})
    except (pae.SchemaErrors, pae.SchemaError) as e:  # type: ignore[attr-defined]
        return AssetCheckResult(
            passed=False,
            severity=AssetCheckSeverity.ERROR,
            metadata={"error": str(e)[:1800]},
        )


@asset_check(
    asset=cleaned_individuals, description="master_key is unique (one row per individual)."
)
def check_unique_master() -> AssetCheckResult:
    df = pl.read_parquet(paths.CLEANED_PARQUET)
    n_dupes = df.height - df["master_key"].n_unique()
    return AssetCheckResult(
        passed=n_dupes == 0, metadata={"duplicate_master_keys": n_dupes, "rows": df.height}
    )


@asset_check(
    asset=dropped_versions, description="kept + dropped == parsed rows (nothing silently lost)."
)
def check_dropped_accounting() -> AssetCheckResult:
    parsed = pl.read_parquet(paths.PARSED_PARQUET).height
    cleaned = pl.read_parquet(paths.CLEANED_PARQUET).height
    dropped = pl.read_parquet(paths.DROPPED_PARQUET).height
    ok = cleaned + dropped == parsed
    return AssetCheckResult(
        passed=ok,
        metadata={"parsed": parsed, "kept": cleaned, "dropped": dropped, "sum": cleaned + dropped},
    )


@asset_check(
    asset=geo_audit, description="Audit captures every row with missing coords or unmapped ISO."
)
def check_geo_audit() -> AssetCheckResult:
    cleaned = pl.read_parquet(paths.CLEANED_PARQUET)
    expected = cleaned.filter(pl.col("lat").is_null() | pl.col("iso_a3").is_null()).height
    audit = pl.read_parquet(paths.GEO_AUDIT_PARQUET).height
    return AssetCheckResult(
        passed=audit == expected, metadata={"audit_rows": audit, "expected": expected}
    )


@asset_check(
    asset=analytical_store, description="DuckDB individuals row count matches the cleaned store."
)
def check_store_rowcount() -> AssetCheckResult:
    import duckdb

    cleaned = pl.read_parquet(paths.CLEANED_PARQUET).height
    con = duckdb.connect(str(paths.DUCKDB_FILE), read_only=True)
    (n,) = con.execute("SELECT count(*) FROM individuals").fetchone()
    con.close()
    return AssetCheckResult(
        passed=int(n) == cleaned, metadata={"duckdb_rows": int(n), "cleaned_rows": cleaned}
    )


@asset_check(
    asset=web_export,
    description="Web Parquet exists, row count matches cleaned, and stats JSON is valid.",
)
def check_web_export() -> AssetCheckResult:
    import json

    cleaned = pl.read_parquet(paths.CLEANED_PARQUET).height
    if not paths.WEB_PARQUET.exists() or not paths.WEB_STATS_JSON.exists():
        return AssetCheckResult(passed=False, metadata={"reason": "web artifact missing"})
    web_rows = pl.read_parquet(paths.WEB_PARQUET).height
    with open(paths.WEB_STATS_JSON, encoding="utf-8") as fh:
        stats = json.load(fh)
    ancient = stats["counts"]["ancient_individuals"]
    ok = web_rows == cleaned and ancient > 0
    return AssetCheckResult(
        passed=ok, metadata={"web_rows": web_rows, "cleaned_rows": cleaned, "ancient": ancient}
    )


ALL_ASSETS = [
    raw_anno,
    parsed_anno,
    cleaned_individuals,
    dropped_versions,
    geo_audit,
    analytical_store,
    web_export,
]
ALL_CHECKS = [
    check_raw_checksum,
    check_parsed_header,
    check_contract,
    check_unique_master,
    check_dropped_accounting,
    check_geo_audit,
    check_store_rowcount,
    check_web_export,
]
