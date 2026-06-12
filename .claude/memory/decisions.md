# Decisions & data findings — AADR Explorer

One entry per non-obvious data finding or architecture decision. Newest at top.
All facts below were verified against the real file in this session (not assumed).

---

## Present-day filter validates the 13,571 figure
**Summary:** `is_present_day = (Date mean in BP == 0) AND (Full Date == "present")`. The real file has 17,468 data rows; 3,897 are present-day → 13,571 ancient — exactly the AADR-published ancient count. We DERIVE this, never hardcode.

## AADR v62 pinning: DOI resolves to "latest", so pin a Dataverse *version* + checksum
**Summary:** DOI `10.7910/DVN/FFIDCW` now points to v66.p1 (Dataverse v14, 2026). AADR v62.0 = Dataverse v9.0 (2024-09-16) is no longer individually downloadable via the access API. We pin the canonical retrievable form **v62.0.p1 (Dataverse v11.0), dataFile id `13994492`**, verified by SHA-256 `1935ecee2cce87421fde1180ea9b139566718864ced8ae9edeeed6724fb5c089` (8,181,547 bytes, plain text). Fallback mirror: `MYangLab/aadr-visualizer` `data/v62.0_1240k_public.anno` (pin commit). Documented openly as the reproducibility story.

## The `.anno` has 42 columns (not ~35)
**Summary:** Verbatim header captured in `aadr_explorer/columns.py` as the single source of truth. Key indices: Genetic ID=0, Master ID=1, doi=6, repository=7, Method=8, Date mean BP=9, Date sd BP=10, Full Date=11, Group ID=13, Locality=14, Political Entity=15, Lat.=16, Long.=17, SNPs 1240k=22, SNPs HO=23, Molecular Sex=24, Y terminal=27, Y ISOGG=28, Y manual=29, mtDNA hap=31, ASSESSMENT=40, ASSESSMENT WARNING=41. Parser reconciles the live header against these and fails loud on drift.

## ASSESSMENT is 11 values → bucket by family keyword
**Summary:** Real values (all 17,468 rows): PASS 15546, QUESTIONABLE 768, PROVISIONAL_PASS 534, CRITICAL 442, MERGE_PASS 95, PROVISIONAL_CRITICAL 38, PROVISIONAL_QUESTIONABLE 29, MERGE_QUESTIONABLE 6, QUESTIONABLE_...UDG 5, MERGE_CRITICAL 3, REVIEW_CRITICAL 2. `qc_bucket` derived by family keyword: contains CRITICAL→CRITICAL, QUESTIONABLE→QUESTIONABLE, PASS→PASS, else OTHER. Empty `ASSESSMENT` (rare) → OTHER.

## Null sentinel is `..`; Molecular Sex has a stray value
**Summary:** AADR uses `..` for missing → mapped to null at read time (also `""`, `n/a`, `NA`). 650 rows have missing Lat. Molecular Sex values: M 9601, F 7269, U 597, and one `F (XXX)`. Normalize: first char M/F else U → {M,F,U}.

## Date provenance from Full Date / Method
**Summary:** `date_provenance = radiocarbon` if Full Date matches the calibrated-14C pattern (`calBCE/calCE` with `(… BP, LabNo)`) or Method contains a calibration/IntCal/OxCal/"Direct" marker; else `context`. present-day rows → `context`. Free text is NOT fully structured (per mission).

## Front-end data path: one published Parquet, read by DuckDB-WASM in-browser
**Summary:** Pipeline publishes a compact ancient-subset Parquet to `web/public/data/`. The browser loads it via DuckDB-WASM; the map queries it → Arrow → deck.gl binary attrs, filters are SQL predicates, and the SQL console runs user queries against the same table. Keeps the DuckDB analytical store literally in the UI.

## DuckDB spatial extension is best-effort
**Summary:** Publish step attempts `INSTALL/LOAD spatial` to add an `ST_Point` geom column; if the extension can't be fetched (offline), it logs a warning and proceeds with lat/lon doubles. So offline fixture tests never block on network.
