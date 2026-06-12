import polars as pl
import pytest

from aadr_explorer import paths
from aadr_explorer.clean import clean_and_audit
from aadr_explorer.parse import parse_anno

FIXTURE = paths.FIXTURES_DIR / "sample.anno"


@pytest.fixture(scope="session")
def parsed() -> pl.DataFrame:
    return parse_anno(FIXTURE)


@pytest.fixture(scope="session")
def cleaned_and_dropped(parsed):
    return clean_and_audit(parsed)


@pytest.fixture(scope="session")
def cleaned(cleaned_and_dropped) -> pl.DataFrame:
    return cleaned_and_dropped[0]


@pytest.fixture(scope="session")
def dropped(cleaned_and_dropped) -> pl.DataFrame:
    return cleaned_and_dropped[1]
