"""The Pandera data contract is enforced here as a CI test (mirrors the Dagster
asset check ``check_contract``)."""

import pandera.errors as pae
import polars as pl
import pytest

from aadr_explorer.contracts import IndividualsContract


def test_contract_passes_on_cleaned_fixture(cleaned):
    validated = IndividualsContract.validate(cleaned, lazy=True)
    assert validated.height == cleaned.height


def test_contract_rejects_bad_latitude(cleaned):
    broken = cleaned.with_columns(pl.lit(999.0).alias("lat"))  # out of [-90, 90]
    with pytest.raises((pae.SchemaError, pae.SchemaErrors)):
        IndividualsContract.validate(broken, lazy=True)


def test_contract_rejects_future_year(cleaned):
    broken = cleaned.with_columns(pl.lit(3000).cast(pl.Int32).alias("year_ce"))  # > 1950
    with pytest.raises((pae.SchemaError, pae.SchemaErrors)):
        IndividualsContract.validate(broken, lazy=True)


def test_contract_rejects_bad_qc_bucket(cleaned):
    broken = cleaned.with_columns(pl.lit("NOPE").alias("qc_bucket"))  # not in enum
    with pytest.raises((pae.SchemaError, pae.SchemaErrors)):
        IndividualsContract.validate(broken, lazy=True)


def test_contract_is_strict_about_extra_columns(cleaned):
    broken = cleaned.with_columns(pl.lit(1).alias("surprise_column"))
    with pytest.raises((pae.SchemaError, pae.SchemaErrors)):
        IndividualsContract.validate(broken, lazy=True)
