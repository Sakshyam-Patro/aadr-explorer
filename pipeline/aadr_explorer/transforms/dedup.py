"""Deduplicate to one record per Master ID.

One individual can appear as multiple rows sharing a ``Master ID`` but with
distinct Genetic IDs (``.DG`` / ``.SG`` / ``.AG`` / ``.HO`` etc.). We keep the row
with the highest ``SNPs hit on autosomal targets (1240k)`` and route the losers to
a traceable audit table (every dropped Genetic ID records the winner it deferred
to). ``master_key`` coalesces a missing Master ID to the Genetic ID so nothing is
ever silently merged or dropped. Ordering is fully deterministic (snps desc,
genetic_id asc) so reruns are bit-stable.
"""

from __future__ import annotations

import polars as pl


def _master_key_expr() -> pl.Expr:
    return pl.coalesce([pl.col("master_id"), pl.col("genetic_id")]).alias("master_key")


def dedup_by_master(df: pl.DataFrame) -> tuple[pl.DataFrame, pl.DataFrame]:
    """Return ``(kept, dropped)``. ``kept`` has one row per ``master_key``."""
    df = df.with_columns(_master_key_expr())
    rank = pl.col("n_snps_1240k").fill_null(-1)

    # Within each master_key, the "kept" row = max 1240k snps, tie-broken by genetic_id.
    kept_id = (
        pl.col("genetic_id")
        .sort_by([rank, pl.col("genetic_id")], descending=[True, False])
        .first()
        .over("master_key")
    )
    kept_snps = (
        pl.col("n_snps_1240k")
        .sort_by([rank, pl.col("genetic_id")], descending=[True, False])
        .first()
        .over("master_key")
    )

    df = df.with_columns(
        _kept_genetic_id=kept_id,
        _kept_n_snps_1240k=kept_snps,
    )
    df = df.with_columns(_is_kept=(pl.col("genetic_id") == pl.col("_kept_genetic_id")))

    kept = (
        df.filter(pl.col("_is_kept"))
        .drop(["_kept_genetic_id", "_kept_n_snps_1240k", "_is_kept"])
        .sort("master_key")
    )
    dropped = (
        df.filter(~pl.col("_is_kept"))
        .select(
            "genetic_id",
            "master_key",
            "master_id",
            "group_id",
            "n_snps_1240k",
            pl.col("_kept_genetic_id").alias("kept_genetic_id"),
            pl.col("_kept_n_snps_1240k").alias("kept_n_snps_1240k"),
            pl.lit("lower_1240k_snp_coverage_than_kept_sibling").alias("drop_reason"),
        )
        .sort(["master_key", "genetic_id"])
    )
    return kept, dropped
