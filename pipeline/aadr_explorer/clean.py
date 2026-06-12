"""Clean / derive / dedup the parsed frame into the contract-shaped store.

Pipeline: numeric casts -> date derivations -> QC + sex normalization ->
culture parse -> geo standardization + coordinate backfill -> dedup by Master ID
-> select exactly the contract columns. Pure function; no Dagster, no I/O.
"""

from __future__ import annotations

import polars as pl

from .contracts import CONTRACT_COLUMNS
from .transforms import culture, dates, dedup, geo, qc


def _to_int(col: str) -> pl.Expr:
    # strip thousands separators / stray spaces, then non-strict cast (bad -> null)
    return pl.col(col).str.replace_all(r"[,\s]", "").cast(pl.Int64, strict=False).alias(col)


def _to_float(col: str) -> pl.Expr:
    return pl.col(col).str.replace_all(r"[,\s]", "").cast(pl.Float64, strict=False).alias(col)


def derive(parsed: pl.DataFrame) -> pl.DataFrame:
    """Apply all per-row derivations (no dedup, no column selection)."""
    df = parsed.with_columns(
        _to_float("date_bp"),
        _to_float("date_sd_bp"),
        _to_float("lat"),
        _to_float("lon"),
        _to_int("n_snps_1240k"),
        _to_int("n_snps_ho"),
        _to_int("year_published"),
    )
    df = df.with_columns(
        dates.year_ce_expr(),
        dates.provenance_expr(),
        dates.is_present_day_expr(),
        qc.qc_bucket_expr(),
        qc.molecular_sex_expr(),
    )
    df = culture.add_culture_columns(df)  # + population_label, culture, period, is_outlier
    df = geo.add_geo_columns(df)  # + iso_a3, country_name, region, subregion, coord_backfilled
    return df


def _select_contract(df: pl.DataFrame) -> pl.DataFrame:
    return df.select(CONTRACT_COLUMNS).with_columns(
        pl.col("year_ce").cast(pl.Int32),
        pl.col("coord_backfilled").cast(pl.Boolean),
        pl.col("is_outlier").cast(pl.Boolean),
        pl.col("is_present_day").cast(pl.Boolean),
    )


def clean_and_audit(parsed: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Return ``(cleaned, dropped)``: deduped contract-shaped store + dropped audit."""
    derived = derive(parsed)
    kept, dropped = dedup.dedup_by_master(derived)
    cleaned = _select_contract(kept)
    return cleaned, dropped


def clean_individuals(parsed: pl.DataFrame) -> pl.DataFrame:
    return clean_and_audit(parsed)[0]


def compute_dropped(parsed: pl.DataFrame, cleaned: pl.DataFrame) -> pl.DataFrame:
    """Recover the dropped-versions audit from parsed + cleaned (no full recompute).

    Every parsed Genetic ID maps to exactly one kept (winning) Genetic ID via its
    master_key; rows whose Genetic ID is not the winner are the dropped versions.
    """
    p = parsed.with_columns(
        master_key=pl.coalesce([pl.col("master_id"), pl.col("genetic_id")]),
        n_snps_1240k=pl.col("n_snps_1240k")
        .str.replace_all(r"[,\s]", "")
        .cast(pl.Int64, strict=False),
    ).select("genetic_id", "master_key", "master_id", "group_id", "n_snps_1240k")

    winners = cleaned.select(
        "master_key",
        pl.col("genetic_id").alias("kept_genetic_id"),
        pl.col("n_snps_1240k").alias("kept_n_snps_1240k"),
    )

    return (
        p.join(winners, on="master_key", how="left")
        .filter(pl.col("genetic_id") != pl.col("kept_genetic_id"))
        .with_columns(drop_reason=pl.lit("lower_1240k_snp_coverage_than_kept_sibling"))
        .sort(["master_key", "genetic_id"])
    )
