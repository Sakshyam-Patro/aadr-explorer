"""Unit tests for the pure transform helpers."""

import polars as pl

from aadr_explorer.transforms.culture import parse_group_id
from aadr_explorer.transforms.dates import bp_to_year_ce, classify_provenance
from aadr_explorer.transforms.dedup import dedup_by_master
from aadr_explorer.transforms.geo import to_iso3
from aadr_explorer.transforms.qc import bucket_assessment, normalize_sex


class TestDates:
    def test_bp_to_year_ce(self):
        assert bp_to_year_ce(0) == 1950  # present-day reference
        assert bp_to_year_ce(1950) == 0  # 0 CE/BCE boundary
        assert bp_to_year_ce(8025) == -6075  # Loschbour ~6075 BCE
        assert bp_to_year_ce(None) is None

    def test_provenance_radiocarbon(self):
        # Format 1 (direct radiocarbon) carries the conventional radiocarbon age
        assert (
            classify_provenance("6221-5986 calBCE (7205±50 BP, OxA-7738)", "Direct: IntCal20")
            == "radiocarbon"
        )
        assert classify_provenance("2624-2350 calBCE (3990+/-40 BP, Ua-35016)", "") == "radiocarbon"

    def test_provenance_context(self):
        assert classify_provenance("2500-1700 BCE", "Context") == "context"
        assert classify_provenance("present", "..") == "context"
        assert classify_provenance(None, None) == "context"


class TestQC:
    def test_bucket_families(self):
        assert bucket_assessment("PASS") == "PASS"
        assert bucket_assessment("PROVISIONAL_PASS") == "PASS"
        assert bucket_assessment("MERGE_PASS") == "PASS"
        assert bucket_assessment("QUESTIONABLE") == "QUESTIONABLE"
        assert bucket_assessment("PROVISIONAL_QUESTIONABLE") == "QUESTIONABLE"
        assert bucket_assessment("CRITICAL") == "CRITICAL"
        assert bucket_assessment("REVIEW_CRITICAL") == "CRITICAL"
        assert bucket_assessment(None) == "OTHER"
        assert bucket_assessment("something_else") == "OTHER"

    def test_normalize_sex(self):
        assert normalize_sex("M") == "M"
        assert normalize_sex("F") == "F"
        assert normalize_sex("F (XXX)") == "F"  # the one odd v62 value
        assert normalize_sex("U") == "U"
        assert normalize_sex(None) == "U"
        assert normalize_sex("") == "U"


class TestCulture:
    def test_period_codes_uppercase(self):
        # quality marker "lc" (low coverage) must NOT be read as LC (Late Chalcolithic)
        assert parse_group_id("Estonia_IA_lc.SG")["period"] == "Iron Age"
        assert parse_group_id("Estonia_BA.SG")["period"] == "Bronze Age"
        assert parse_group_id("Luxembourg_Mesolithic.AG")["period"] == "Mesolithic"

    def test_outlier_flag(self):
        assert parse_group_id("Ignore_Russia_Early_o.SG")["is_outlier"] is True
        assert parse_group_id("Greece_Logkas_MBA.SG")["is_outlier"] is False

    def test_culture_extraction(self):
        r = parse_group_id("China_Xinjiang_Beifang_Xiaohe_BA")
        assert r["culture"] == "Xinjiang Beifang Xiaohe"
        assert r["period"] == "Bronze Age"
        assert r["population_label"] == "China_Xinjiang_Beifang_Xiaohe_BA"


class TestGeo:
    def test_iso_overrides_and_lookup(self):
        assert to_iso3("USA") == "USA"
        assert to_iso3("Russia") == "RUS"
        assert to_iso3("Turkey") == "TUR"
        assert to_iso3("Czechia") == "CZE"
        assert to_iso3("Germany") == "DEU"  # plain pycountry lookup
        assert to_iso3("Abkhazia") == "GEO"  # de-facto -> recognized state
        assert to_iso3("Botswana or Namibia") is None  # ambiguous -> null
        assert to_iso3("..") is None
        assert to_iso3(None) is None


class TestDedup:
    def test_keeps_max_snp(self):
        df = pl.DataFrame(
            {
                "genetic_id": ["X.AG", "X.SG", "Y.DG"],
                "master_id": ["X", "X", "Y"],
                "group_id": ["g", "g", "h"],
                "n_snps_1240k": [100, 500, 42],
            }
        )
        kept, dropped = dedup_by_master(df)
        assert kept.height == 2
        assert dropped.height == 1
        # the kept X row is the higher-coverage one
        kept_x = kept.filter(pl.col("master_key") == "X")
        assert kept_x["genetic_id"][0] == "X.SG"
        assert kept_x["n_snps_1240k"][0] == 500
        # the dropped row records the winner it deferred to
        assert dropped["kept_genetic_id"][0] == "X.SG"

    def test_null_master_uses_genetic_id(self):
        df = pl.DataFrame(
            {
                "genetic_id": ["A", "B"],
                "master_id": [None, None],
                "group_id": ["g", "g"],
                "n_snps_1240k": [10, 20],
            }
        )
        kept, dropped = dedup_by_master(df)
        assert kept.height == 2  # distinct genetic ids -> distinct master_keys
        assert dropped.height == 0
