"""The AADR v62 ``.anno`` column contract — the single source of truth.

These 42 verbatim header strings were captured from the real pinned file
(Dataverse file id 13994492, ``v62.0.p1_1240k_public.anno``). The parser
reconciles the *live* header against ``ANNO_COLUMNS_V62`` and fails loud on any
drift, then renames columns positionally to the stable ``SHORT_NAMES`` used
everywhere downstream. Never reorder these lists independently — they are
aligned by position.
"""

from __future__ import annotations

# Verbatim header, exactly as it appears in v62.0.p1_1240k_public.anno (42 cols).
# NOTE: index 28 contains an intentional double-space ("Y haplogroup  in ISOGG"),
# preserved here so strict reconciliation matches the real file byte-for-byte.
ANNO_COLUMNS_V62: list[str] = [
    'Genetic ID (suffixes: ".DG" is a high coverage shotgun genome with diploid genotype calls, ".AG" is shotgun data with each position in the genome represented by a randomly chosen sequence, ".HO" is Affymetrix Human Origins genotype data)',
    "Master ID",
    "Skeletal code",
    "Skeletal element",
    "Year data from this individual was first published [for a present-day individuals we give the data of the data reported here; missing GreenScience 2010 (Vi33.15, Vi33.26), Olalde2018 (I2657), RasmussenNature2010 (Australian)]",
    "Publication abbreviation",
    "doi for publication of this representation of the data",
    "Link to the most permanent repository hosting these data",
    "Method for Determining Date; unless otherwise specified, calibrations use 95.4% intervals from OxCal v4.4.2 Bronk Ramsey (2009); r5; Atmospheric data from Reimer et al (2020)",
    "Date mean in BP in years before 1950 CE [OxCal mu for a direct radiocarbon date, and average of range for a contextual date]",
    "Date standard deviation in BP [OxCal sigma for a direct radiocarbon date, and standard deviation of the uniform distribution between the two bounds for a contextual date]",
    "Full Date One of two formats. (Format 1) 95.4% CI calibrated radiocarbon age (Conventional Radiocarbon Age BP, Lab number) e.g. 2624-2350 calBCE (3990±40 BP, Ua-35016). (Format 2) Archaeological context range, e.g. 2500-1700 BCE",
    "Age at death, Morphological sex from physical anthropology",
    "Group ID",
    "Locality",
    "Political Entity",
    "Lat.",
    "Long.",
    "Pulldown Strategy",
    "Suffices (indicating data types used for sources which can be a subset of that in bam)",
    "Data type",
    "No. Libraries",
    "SNPs hit on autosomal targets (Computed using easystats on 1240k snpset)",
    "SNPs hit on autosomal targets (Computed using easystats on HO snpset)",
    "Molecular Sex",
    "Sum total of ROH segments >4 cM",
    "Sum total of ROH segments >20cM",
    "Y haplogroup in terminal mutation notation automatically called based on Yfull with the software described in Lazaridis et al. Science 2022",
    "Y haplogroup  in ISOGG v15.73 notation automatically called based on Yfull with the software described in Lazaridis et al. Science 2022",
    "Y haplogroup manually called if different from automatic",
    "mtDNA coverage (merged data)",
    "mtDNA haplogroup if >2x or published",
    "mtDNA match to consensus if >2x (merged data)",
    "Damage rate in first nucleotide on sequences overlapping 1240k targets (merged data)",
    "Sex ratio [Y/(Y+X) counts] (merged data)",
    "ANGSD MOM 95% CI truncated at 0 (only if male and >=200 SNPs)",
    "hapConX 95% CI truncated at 0 (only if male and >=2000 SNPs covered on X chromosome)",
    "Library type (minus=no.damage.correction, half=damage.retained.at.last.position, plus=damage.fully.corrected, ds=double.stranded.library.preparation, ss=single.stranded.library.preparation)",
    "Libraries",
    "endogenous by library (computed on shotgun data)",
    "ASSESSMENT",
    "ASSESSMENT WARNING",
]

# Stable snake_case names, aligned BY POSITION to ANNO_COLUMNS_V62.
SHORT_NAMES: list[str] = [
    "genetic_id",  # 0
    "master_id",  # 1
    "skeletal_code",  # 2
    "skeletal_element",  # 3
    "year_published",  # 4
    "publication",  # 5
    "doi",  # 6
    "repository",  # 7
    "date_method",  # 8
    "date_bp",  # 9
    "date_sd_bp",  # 10
    "full_date",  # 11
    "age_sex_morph",  # 12
    "group_id",  # 13
    "locality",  # 14
    "political_entity",  # 15
    "lat",  # 16
    "lon",  # 17
    "pulldown_strategy",  # 18
    "suffices",  # 19
    "data_type",  # 20
    "n_libraries",  # 21
    "n_snps_1240k",  # 22
    "n_snps_ho",  # 23
    "molecular_sex",  # 24
    "roh_4cm",  # 25
    "roh_20cm",  # 26
    "y_hap_terminal",  # 27
    "y_hap_isogg",  # 28
    "y_hap_manual",  # 29
    "mt_coverage",  # 30
    "mt_hap",  # 31
    "mt_match",  # 32
    "damage_rate",  # 33
    "sex_ratio",  # 34
    "angsd_mom",  # 35
    "hapconx",  # 36
    "library_type",  # 37
    "libraries",  # 38
    "endogenous",  # 39
    "assessment",  # 40
    "assessment_warning",  # 41
]

assert len(ANNO_COLUMNS_V62) == len(SHORT_NAMES) == 42, "column lists must stay aligned at 42"

# Cell values that AADR uses to mean "missing". Mapped to null at read time.
NULL_SENTINELS: list[str] = ["..", "", "n/a", "N/A", "NA", "na", "..,.."]


class HeaderReconciliationError(ValueError):
    """Raised when the live ``.anno`` header drifts from the pinned v62 contract."""


def reconcile_header(actual: list[str]) -> dict:
    """Compare a live header against the pinned v62 header.

    Returns a structured diff. ``ok`` is True only when the live header equals
    the pinned 42-column header exactly and in order.
    """
    expected = ANNO_COLUMNS_V62
    exp_set, act_set = set(expected), set(actual)
    diff = {
        "ok": actual == expected,
        "n_expected": len(expected),
        "n_actual": len(actual),
        "missing": [c for c in expected if c not in act_set],
        "unexpected": [c for c in actual if c not in exp_set],
        "reordered": [],
    }
    if not diff["missing"] and not diff["unexpected"] and actual != expected:
        diff["reordered"] = [
            {"index": i, "expected": e, "actual": a}
            for i, (e, a) in enumerate(zip(expected, actual, strict=False))
            if e != a
        ]
    return diff


def assert_header(actual: list[str]) -> None:
    """Raise :class:`HeaderReconciliationError` if the live header is not the pinned v62 header."""
    diff = reconcile_header(actual)
    if not diff["ok"]:
        raise HeaderReconciliationError(
            "AADR .anno header drift vs pinned v62 contract.\n"
            f"  expected {diff['n_expected']} cols, got {diff['n_actual']}\n"
            f"  missing: {diff['missing'][:3]}{'...' if len(diff['missing']) > 3 else ''}\n"
            f"  unexpected: {diff['unexpected'][:3]}{'...' if len(diff['unexpected']) > 3 else ''}\n"
            f"  reordered: {diff['reordered'][:3]}"
        )
