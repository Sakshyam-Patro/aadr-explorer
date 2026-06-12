"""Date handling.

AADR ``Date mean in BP`` is years before 1950 CE. We derive a numeric
``year_ce = 1950 - BP`` for the timeline. We do NOT fully structure the free-text
``Full Date`` — we only classify provenance as ``radiocarbon`` vs ``context``
(per the mission), since Format 1 (direct radiocarbon) always carries the
conventional radiocarbon age ``(NNNN±NN BP, Lab)`` while Format 2 (archaeological
context range) does not.
"""

from __future__ import annotations

import re

import polars as pl

# Matches the conventional radiocarbon age that only Format-1 (direct date) carries,
# e.g. "3990±40 BP" / "3990 +/- 40 BP". Unicode ± and ASCII variants both allowed.
_RADIOCARBON_RE = r"\d+\s*(?:±|\+/-|\+-)\s*\d+\s*BP"


def bp_to_year_ce(bp: float | None) -> int | None:
    """Convert years-before-1950 (BP) to a CE year (negative = BCE)."""
    if bp is None:
        return None
    return int(round(1950 - bp))


def classify_provenance(full_date: str | None, method: str | None) -> str:
    """Return ``"radiocarbon"`` or ``"context"`` for one sample (best-effort)."""
    fd = full_date or ""
    if re.search(_RADIOCARBON_RE, fd):
        return "radiocarbon"
    if (method or "").strip().lower().startswith("direct"):
        return "radiocarbon"
    return "context"


def year_ce_expr() -> pl.Expr:
    return (1950 - pl.col("date_bp")).round(0).cast(pl.Int32).alias("year_ce")


def provenance_expr() -> pl.Expr:
    fd = pl.col("full_date").fill_null("")
    method = pl.col("date_method").fill_null("").str.to_lowercase()
    return (
        pl.when(fd.str.contains(_RADIOCARBON_RE) | method.str.starts_with("direct"))
        .then(pl.lit("radiocarbon"))
        .otherwise(pl.lit("context"))
        .alias("date_provenance")
    )


def is_present_day_expr() -> pl.Expr:
    """Present-day individuals: BP==0 AND Full Date is literally ``present``."""
    return (
        (pl.col("date_bp") == 0)
        & (pl.col("full_date").fill_null("").str.to_lowercase().str.strip_chars() == "present")
    ).alias("is_present_day")
