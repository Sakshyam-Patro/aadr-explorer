"""Quality control + molecular sex normalization.

AADR ``ASSESSMENT`` has 11 distinct values in v62 with a clear family structure
(PASS / QUESTIONABLE / CRITICAL, each optionally prefixed PROVISIONAL_ / MERGE_ /
REVIEW_). We bucket by family keyword rather than enumerating literals. Historical
``Ignore_``-prefixed Group IDs and in-label outlier markers set ``is_outlier``.
"""

from __future__ import annotations

import polars as pl

QC_BUCKETS = ["PASS", "QUESTIONABLE", "CRITICAL", "OTHER"]
SEX_VALUES = ["M", "F", "U"]


def bucket_assessment(value: str | None) -> str:
    if value is None:
        return "OTHER"
    s = value.upper()
    # order matters: CRITICAL/QUESTIONABLE families never also contain PASS,
    # but check the more specific severities first for clarity.
    if "CRITICAL" in s:
        return "CRITICAL"
    if "QUESTIONABLE" in s:
        return "QUESTIONABLE"
    if "PASS" in s:
        return "PASS"
    return "OTHER"


def normalize_sex(value: str | None) -> str:
    if not value:
        return "U"
    c = value.strip()[:1].upper()
    return c if c in ("M", "F") else "U"


def qc_bucket_expr() -> pl.Expr:
    a = pl.col("assessment").fill_null("").str.to_uppercase()
    return (
        pl.when(a.str.contains("CRITICAL"))
        .then(pl.lit("CRITICAL"))
        .when(a.str.contains("QUESTIONABLE"))
        .then(pl.lit("QUESTIONABLE"))
        .when(a.str.contains("PASS"))
        .then(pl.lit("PASS"))
        .otherwise(pl.lit("OTHER"))
        .alias("qc_bucket")
    )


def molecular_sex_expr() -> pl.Expr:
    first = (
        pl.col("molecular_sex").fill_null("").str.strip_chars().str.slice(0, 1).str.to_uppercase()
    )
    return (
        pl.when(first.is_in(["M", "F"])).then(first).otherwise(pl.lit("U")).alias("molecular_sex")
    )
