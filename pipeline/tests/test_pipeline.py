"""Parse/clean integration tests on the committed fixture (offline-safe), plus a
real-data invariant test that runs locally and skips in CI."""

import polars as pl
import pytest

from aadr_explorer import paths
from aadr_explorer.clean import compute_dropped
from aadr_explorer.columns import ANNO_COLUMNS_V62, HeaderReconciliationError, assert_header
from aadr_explorer.parse import parse_anno

REAL = paths.RAW_DIR / "v62.0.p1_1240k_public.anno"


def test_fixture_parses_42_columns(parsed):
    assert parsed.width == 42
    assert parsed.height > 0
    assert parsed.columns[:2] == ["genetic_id", "master_id"]


def test_header_reconciliation_detects_drift():
    assert_header(ANNO_COLUMNS_V62)  # exact match -> no raise
    with pytest.raises(HeaderReconciliationError):
        assert_header(ANNO_COLUMNS_V62[:-1])  # missing a column
    with pytest.raises(HeaderReconciliationError):
        assert_header(["x"] + ANNO_COLUMNS_V62[1:])  # renamed first column


def test_clean_accounting(parsed, cleaned, dropped):
    # nothing is silently lost: kept + dropped == parsed
    assert cleaned.height + dropped.height == parsed.height


def test_compute_dropped_matches(parsed, cleaned, dropped):
    recovered = compute_dropped(parsed, cleaned)
    assert recovered.height == dropped.height


def test_master_key_unique(cleaned):
    assert cleaned["master_key"].n_unique() == cleaned.height


def test_year_ce_and_provenance(cleaned):
    assert (cleaned["year_ce"] <= 1950).all()
    assert set(cleaned["date_provenance"].unique()) <= {"radiocarbon", "context"}


def test_present_day_flag(cleaned):
    # present-day = BP==0 & Full Date "present"
    pd = cleaned.filter(pl.col("is_present_day"))
    assert (pd["date_bp"] == 0).all()


def test_contract_columns_shape(cleaned):
    from aadr_explorer.contracts import CONTRACT_COLUMNS

    assert cleaned.columns == CONTRACT_COLUMNS
    assert cleaned.width == 39


@pytest.mark.skipif(
    not REAL.exists(), reason="real AADR file not present (CI runs offline on the fixture)"
)
def test_real_data_ancient_count_invariant():
    """The defining invariant: a correct present-day filter yields exactly 13,571
    ancient individuals (rows, pre-dedup) on the pinned v62.0.p1 file."""
    df = parse_anno(REAL)
    assert df.height == 17468
    derived = df.with_columns(
        pl.col("date_bp").cast(pl.Float64, strict=False).alias("_bp"),
        pl.col("full_date").fill_null("").str.to_lowercase().str.strip_chars().alias("_fd"),
    )
    present = derived.filter((pl.col("_bp") == 0) & (pl.col("_fd") == "present")).height
    assert present == 3897
    assert df.height - present == 13571
