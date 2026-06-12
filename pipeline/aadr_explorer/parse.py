"""Parse the raw ``.anno`` TSV into a typed-by-position polars frame.

Everything is read as Utf8 first (no type inference on messy free-text columns),
the live header is reconciled against the pinned 42-column contract (fails loud on
drift), and columns are renamed positionally to the stable ``SHORT_NAMES``.
Numeric casting happens later, in the clean step.
"""

from __future__ import annotations

from pathlib import Path

import polars as pl

from .columns import ANNO_COLUMNS_V62, NULL_SENTINELS, SHORT_NAMES, assert_header


def parse_anno(path: str | Path) -> pl.DataFrame:
    df = pl.read_csv(
        path,
        separator="\t",
        has_header=True,
        quote_char=None,  # AADR is plain TSV; treat quotes literally
        infer_schema_length=0,  # read every column as Utf8
        null_values=NULL_SENTINELS,
        encoding="utf8",
    )
    assert_header(df.columns)  # raises HeaderReconciliationError on any drift
    df = df.rename(dict(zip(ANNO_COLUMNS_V62, SHORT_NAMES, strict=True)))
    return df
