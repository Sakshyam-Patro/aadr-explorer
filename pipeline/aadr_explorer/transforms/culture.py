"""Best-effort culture / population / period parse from ``Group ID``.

AADR has NO clean culture column. Population/culture is encoded loosely inside
``Group ID`` using Eisenmann-style nomenclature, roughly
``Country_Descriptor..._Period[_qualitymarker][.datatype]``. This module extracts
an *interpretation layer* (clearly labeled as such in the UI + README); it is not
an authoritative taxonomy. The raw ``group_id`` is always retained alongside.

Key AADR convention this parser relies on: **period codes are uppercase**
(``IA``, ``BA``, ``EBA``, ``LN``, ``LC`` …) while **quality / outlier markers are
lowercase** (``lc`` = low coverage, ``o`` = outlier, ``dup``, ``rel`` …). We strip
markers first, then match period words case-insensitively and period *codes*
case-sensitively — otherwise ``_lc`` (low coverage) would be misread as ``LC``
(Late Chalcolithic).
"""

from __future__ import annotations

import re

import polars as pl

# Trailing data-type suffixes (one or more), e.g. "...EBA.SG", "....DG.SG".
_DATATYPE_SUFFIX_RE = re.compile(r"(?:\.(?:SG|AG|DG|HO|WGS|SDG|REF|DAM))+$", re.IGNORECASE)

# Whole-token markers (matched case-insensitively against each token).
_QUALITY_MARKERS = {"lc", "lowcov", "lowcoverage", "hc", "highcov", "dup", "ds", "ss"}
_OUTLIER_MARKERS = {
    "o",
    "outlier",
    "outliers",
    "contam",
    "contaminated",
    "rel",
    "related",
    "pca",
    "pcaoutlier",
    "brother",
    "sister",
    "father",
    "mother",
    "son",
    "daughter",
    "twin",
    "child",
    "kin",
    "family",
}

# Period full words (case-insensitive — multi-char, no collisions).
_PERIOD_WORDS = {
    "paleolithic": "Paleolithic",
    "palaeolithic": "Paleolithic",
    "upperpaleolithic": "Paleolithic",
    "mesolithic": "Mesolithic",
    "neolithic": "Neolithic",
    "aceramic": "Neolithic",
    "chalcolithic": "Chalcolithic",
    "eneolithic": "Chalcolithic",
    "copperage": "Copper Age",
    "bronzeage": "Bronze Age",
    "earlybronzeage": "Bronze Age",
    "middlebronzeage": "Bronze Age",
    "latebronzeage": "Bronze Age",
    "bellbeaker": "Bronze Age",
    "cordedware": "Bronze Age",
    "ironage": "Iron Age",
    "hallstatt": "Iron Age",
    "latene": "Iron Age",
    "scythian": "Iron Age",
    "hellenistic": "Antiquity",
    "roman": "Antiquity",
    "classical": "Antiquity",
    "antiquity": "Antiquity",
    "medieval": "Medieval",
    "earlymedieval": "Medieval",
    "latemedieval": "Medieval",
    "migration": "Medieval",
    "viking": "Medieval",
    "slavic": "Medieval",
    "avar": "Medieval",
    "saxon": "Medieval",
    "byzantine": "Medieval",
    "modern": "Modern",
    "earlymodern": "Modern",
    "historical": "Modern",
    "ottoman": "Modern",
    "postmedieval": "Modern",
    "colonial": "Modern",
}

# Period codes (case-SENSITIVE, uppercase only; >= 2 chars to avoid noise).
_PERIOD_CODES = {
    "UP": "Paleolithic",
    "LUP": "Paleolithic",
    "EUP": "Paleolithic",
    "EN": "Neolithic",
    "MN": "Neolithic",
    "LN": "Neolithic",
    "FN": "Neolithic",
    "PN": "Neolithic",
    "PPN": "Neolithic",
    "PPNA": "Neolithic",
    "PPNB": "Neolithic",
    "PPNC": "Neolithic",
    "EC": "Chalcolithic",
    "MC": "Chalcolithic",
    "LC": "Chalcolithic",
    "CA": "Chalcolithic",
    "BA": "Bronze Age",
    "EBA": "Bronze Age",
    "MBA": "Bronze Age",
    "LBA": "Bronze Age",
    "IA": "Iron Age",
    "EIA": "Iron Age",
    "MIA": "Iron Age",
    "LIA": "Iron Age",
}


def _match_period(token: str) -> str | None:
    return _PERIOD_WORDS.get(token.lower()) or _PERIOD_CODES.get(token)


def parse_group_id(group_id: str | None) -> dict:
    """Parse one Group ID into ``population_label`` / ``culture`` / ``period`` / ``is_outlier``."""
    raw = (group_id or "").strip()
    is_outlier = False

    label = raw
    if label.lower().startswith("ignore_") or label.lower().startswith("ignore."):
        is_outlier = True
        label = re.sub(r"(?i)^ignore[_.]", "", label)

    label = _DATATYPE_SUFFIX_RE.sub("", label)  # drop trailing data-type suffix(es)
    population_label = label or None

    # split on both "_" and "." for detection; drop markers (flag outliers)
    raw_tokens = [t for t in re.split(r"[._]", label) if t]
    tokens: list[str] = []
    for tok in raw_tokens:
        low = tok.lower()
        if low in _OUTLIER_MARKERS:
            is_outlier = True
            continue
        if low in _QUALITY_MARKERS:
            continue
        tokens.append(tok)

    # period: last matching token (period usually trails)
    period = None
    period_idx = None
    for i in range(len(tokens) - 1, -1, -1):
        canon = _match_period(tokens[i])
        if canon:
            period, period_idx = canon, i
            break

    # culture: descriptive tokens between the leading country token and the period
    culture_tokens: list[str] = []
    for i, tok in enumerate(tokens):
        if i == 0:  # leading token ~= country/region
            continue
        if period_idx is not None and i >= period_idx:
            continue
        if _match_period(tok):
            continue
        culture_tokens.append(tok)
    culture = " ".join(culture_tokens) if culture_tokens else None

    return {
        "population_label": population_label,
        "culture": culture,
        "period": period,
        "is_outlier": is_outlier,
    }


_CULTURE_STRUCT = pl.Struct(
    [
        pl.Field("population_label", pl.Utf8),
        pl.Field("culture", pl.Utf8),
        pl.Field("period", pl.Utf8),
        pl.Field("is_outlier", pl.Boolean),
    ]
)


def add_culture_columns(df: pl.DataFrame) -> pl.DataFrame:
    """Add population_label / culture / period / is_outlier from group_id."""
    parsed = (
        df.select("group_id")
        .with_columns(
            pl.col("group_id")
            .map_elements(parse_group_id, return_dtype=_CULTURE_STRUCT)
            .alias("_c")
        )
        .unnest("_c")
        .drop("group_id")
    )
    return df.hstack(parsed)
