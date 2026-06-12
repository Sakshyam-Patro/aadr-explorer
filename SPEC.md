# SPEC — AADR Explorer

## One-line pitch
An interactive map-and-timeline explorer over the Allen Ancient DNA Resource (AADR v62.0), backed by an observable, validated, reproducible data-engineering pipeline.

## What we are building
1. **Pipeline** (`pipeline/`): a Dagster project that turns the raw AADR v62 `.anno` metadata file into a clean analytical store (DuckDB + Parquet), with a Pandera data contract enforced as Dagster asset checks and CI tests.
2. **Explorer** (`web/`): a Next.js app with a deck.gl `ScatterplotLayer` over a MapLibre dark basemap, a time slider that animates samples across millennia (GPU `DataFilterExtension`), faceted filters, an Observable Plot timeline histogram, per-sample popups linking to the source publication, an in-browser **DuckDB-WASM SQL console**, and a **Pipeline page** (lineage + data contract + live counts).

## Scope boundaries
- Ingest **only** the `.anno` metadata (+ derived artifacts). **Never** download the multi-GB `.geno`/`.snp` genotype matrix.
- AADR has **no** admixture proportions / PCA / ancestry components / migration vectors. The app visualizes curated **metadata only** and says so.
- `culture`/`population` parsed from `Group ID` is an **interpretation layer**, not authoritative taxonomy.

## Success criteria (Definition of Done — each must be verified by a real tool result)
1. **One command** reproduces the whole pipeline from a clean checkout (download pinned AADR → clean analytical store), idempotently.
2. The **Pandera contract passes** on the cleaned data and is wired as a Dagster asset check + a CI test that runs on every push.
3. The **Dagster lineage graph renders** and every asset has ≥1 check.
4. The cleaned store has: numeric `year_ce`, a radiocarbon/context provenance flag, deduped one-row-per-Master-ID, ISO-3166 geography, a parsed culture/population facet, and a QC flag — with row counts and dropped-row counts reported and traceable.
5. The web app loads, plots samples on the map, the timeline animates, all filters work (culture, Y-hap, mt-hap, country, SNP coverage, sex, QC), and sample popups link to the source `Publication`/DOI.
6. The app renders smoothly at full v62 scale (~13.5k points) without jank.
7. **README** leads with: pitch, architecture diagram, Dagster DAG screenshot, data-contract excerpt, data caveats (culture/QC/no-admixture), reproducibility instructions, and proper AADR citation (Mallick et al. 2024 + v62 DOI + a note to cite original source publications).
8. The front end is deployable (Vercel) and the data artifact is hostable for free.
9. Tests pass; `CLAUDE.md` and `.claude/memory/` reflect the final state; git history is incremental and clean.

## Verified data facts (this build targets these exactly)
- Source: AADR v62.0 → pinned Dataverse v62.0.p1, dataFile id `13994492`, SHA-256 `1935ecee…fb5c089`, 17,468 data rows, **42** tab-delimited columns.
- Ancient individuals: **13,571** (= 17,468 − 3,897 present-day), derived via `is_present_day = (BP==0 & Full Date=="present")`.
- Citation: Mallick S, et al. *The Allen Ancient DNA Resource (AADR): A curated compendium of ancient human genomes.* Scientific Data 11, 182 (2024). https://doi.org/10.1038/s41597-024-03031-7 — dataset DOI https://doi.org/10.7910/DVN/FFIDCW.
