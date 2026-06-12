# AADR Explorer

**An interactive map-and-timeline browser over the Allen Ancient DNA Resource (AADR v62), backed by an observable, validated, fully reproducible data-engineering pipeline.**

Plot ~13.5k ancient-DNA samples on a world map by their excavation coordinates, animate them appearing across millennia, filter by population/culture, haplogroup, country, coverage, sex, and QC — and query the same analytical store live with in-browser SQL. Behind it, a Dagster pipeline turns the raw AADR release into a clean DuckDB/Parquet store, gated by a strict Pandera data contract.

![Architecture](docs/architecture.svg)

---

## Why this exists

The AADR is a Reich-Lab compendium of published human ancient DNA. Its public release is a ~8 MB tab-delimited `.anno` metadata file with **42 messy columns**: years-before-1950 dates mixed with free-text radiocarbon strings, missing/typo'd coordinates, one individual spread across multiple rows, no clean culture column, and an 11-value QC field. This project is two things at once:

1. **A data-engineering artifact** — a pinned, idempotent, checked, and tested pipeline whose rigor is visible, not hidden. The lineage graph, the data contract, and the row/drop accounting are first-class.
2. **A shareable explorer** — a polished "dark observatory" front end that makes 13.5k samples legible across space and 50,000 years of time.

---

## What it does

- **Map** — deck.gl `ScatterplotLayer` (glowing halo + core) over a token-free CARTO dark basemap, points colored by a time gradient.
- **Animated timeline** — a GPU `DataFilterExtension` reveals samples as the time window sweeps across millennia (no per-frame re-query).
- **Synchronized histogram** — an Observable Plot timeline of sample counts, color-graded and brushed to the time window.
- **Faceted filters** — population/culture period, Y-haplogroup, mt-haplogroup, country (ISO-3166), 1240k SNP coverage, molecular sex, and QC bucket. Defaults to PASS-quality ancient samples; flagged outliers and present-day references are opt-in.
- **Per-sample popups** — every field plus a link to the source publication DOI.
- **In-browser SQL console** — a DuckDB-WASM console querying the *same* published Parquet the map reads.
- **Pipeline page** — the asset lineage, the data contract, and the live row/drop counts, in the app.

---

## The data-engineering story

### Pinned, not "latest"
The Dataverse DOI [`10.7910/DVN/FFIDCW`](https://doi.org/10.7910/DVN/FFIDCW) resolves to the **latest** release (v66.p1 as of June 2026). For reproducibility we pin a specific Dataverse **file id `13994492`** (AADR **v62.0.p1**, the canonical retrievable form of v62.0) and verify its **SHA-256** after download. A re-run is a no-op when the local checksum matches (idempotent). We download **only** the `.anno` metadata — never the multi-GB genotype matrix.

> The original v62.0 (Dataverse v9.0, 2024-09-16) is no longer individually retrievable via the access API; v62.0.p1 is its patched, retrievable form and yields **exactly 13,571 ancient individuals** (raw rows, pre-dedup) — matching the AADR-published figure; 12,761 remain as unique ancient individuals after deduplication by Master ID. See [`.claude/memory/decisions.md`](.claude/memory/decisions.md).

### Orchestrated, checked, idempotent
Each stage is a Dagster **asset** with **asset checks**; the DAG is version-partitioned so loading a new release is just a new partition.

![Asset lineage](docs/lineage.svg)

> Run `make ui` for the live, interactive Dagster lineage graph at `http://localhost:3000`.

| Asset | Does | Checks |
|---|---|---|
| `raw_anno` | checksum-gated download of the pinned `.anno` | SHA-256 matches manifest |
| `parsed_anno` | polars TSV read, reconcile the live 42-col header | header reconciles, 42 cols, rows > 0 |
| `cleaned_individuals` | derive `year_ce`, provenance, geo, culture, QC; dedup by Master ID | **Pandera contract**, `master_key` unique |
| `dropped_versions` | every dropped duplicate + the winner it deferred to | `kept + dropped == parsed` |
| `geo_audit` | rows with missing coords / unmapped ISO (never dropped) | audit captures all missing |
| `analytical_store` | DuckDB build (spatial geometry, best-effort) | rowcount matches cleaned |
| `web_export` | compact web Parquet + `pipeline_stats.json` | rows + stats valid |

### The cleaned store (verified on the real file)
17,468 raw rows → **16,494 deduped individuals** (974 duplicate versions routed to a traceable audit), of which **12,761 unique ancient** + 3,733 present-day. QC: 15,314 PASS / 757 QUESTIONABLE / 423 CRITICAL. Geography: 16,473 ISO-mapped (21 unmapped, flagged), 626 missing coords (22 backfilled). All counts are computed and reported, never hardcoded.

### Data contract (Pandera, strict) — excerpt
The full 39-column contract lives in [`pipeline/aadr_explorer/contracts.py`](pipeline/aadr_explorer/contracts.py); it is enforced as a Dagster asset check **and** a CI test.

```python
class IndividualsContract(pa.DataFrameModel):
    genetic_id: str = pa.Field(nullable=False)
    master_key: str = pa.Field(nullable=False, unique=True)          # one row per individual
    year_ce: int = pa.Field(nullable=False, le=1950)                 # = 1950 - BP
    date_bp: float = pa.Field(nullable=False, ge=0)
    date_provenance: str = pa.Field(isin=["radiocarbon", "context"]) # parsed from Full Date
    lat: float = pa.Field(nullable=True, ge=-90, le=90)
    lon: float = pa.Field(nullable=True, ge=-180, le=180)
    iso_a3: str = pa.Field(nullable=True, str_matches=r"^[A-Z]{3}$")
    molecular_sex: str = pa.Field(isin=["M", "F", "U"])
    qc_bucket: str = pa.Field(isin=["PASS", "QUESTIONABLE", "CRITICAL", "OTHER"])
    n_snps_1240k: int = pa.Field(nullable=True, ge=0)
    # ... + culture/period/region/haplogroups/flags

    class Config:
        strict = True   # exactly these columns, these types
        coerce = True
```

---

## Data caveats (read these)

- **Culture & period are an interpretation layer.** The AADR has no clean culture column; we parse `population_label` / `culture` / `period` best-effort from the Eisenmann-style `Group ID` (period codes are uppercase, e.g. `EBA`/`IA`; quality markers like `lc` = low coverage are lowercase and stripped). The raw `group_id` is always retained. Treat parsed culture as interpretive, not authoritative taxonomy.
- **QC is bucketed.** The 11 distinct `ASSESSMENT` values collapse to `PASS` / `QUESTIONABLE` / `CRITICAL` / `OTHER` by family keyword. Historical `Ignore_`-prefixed Group IDs and in-label outlier markers set `is_outlier`. The map defaults to PASS, non-outlier, ancient; everything else is an explicit toggle.
- **No admixture, PCA, or ancestry components.** The AADR is genotypes + metadata only. This app visualizes curated metadata and never implies otherwise.
- **Geography is backfilled, never silently dropped.** Coordinates are standardized to ISO-3166 + UN region/sub-region; a curated backfill (reused from `MYangLab/aadr-visualizer`) fills a few known localities; the rest is flagged in the geo audit.

---

## Reproduce it — one command

**Prerequisites:** [`uv`](https://docs.astral.sh/uv/) and Node 22+. The pipeline downloads only the pinned `.anno` (~8 MB).

```bash
make repro      # uv sync + materialize the whole DAG (download -> clean -> publish), idempotent
```

This produces `pipeline/data/published/aadr.duckdb`, audit Parquets, and the web artifacts in `web/public/data/`. Other targets:

```bash
make ui         # live Dagster lineage UI            -> http://localhost:3000
make test       # pytest (offline; committed fixture) -> 25 tests incl. the Pandera contract
make lint       # ruff check + format check
make web-dev    # the Next.js explorer                -> http://localhost:3000
```

Or with Docker (writes artifacts to a mounted volume):

```bash
docker build -t aadr-pipeline .
docker run --rm -v "$PWD/web/public/data:/app/web/public/data" aadr-pipeline
```

---

## Repository layout

```
pipeline/                      uv-managed Dagster project (Python)
  aadr_explorer/
    columns.py                 verbatim 42-col v62 header (source of truth) + reconciliation
    download.py parse.py clean.py publish.py
    transforms/                dates · geo · culture · qc · dedup  (pure, unit-tested)
    contracts.py               Pandera DataFrameModel (the data contract)
    assets/__init__.py         Dagster assets + asset checks
  tests/                       transforms · contract · invariants  (offline fixture)
  data/pinned/manifest.json    pinned file id + SHA-256
web/                           Next.js explorer (TypeScript)
  lib/                         duckdb-wasm data layer · query builders · color ramp
  components/                  MapView · TimeSlider · Filters · TimelineHistogram · SamplePopup · SqlConsole
  app/                         / (explorer) · /pipeline (lineage + contract + stats)
  public/data/                 committed Parquet + stats (self-contained deploy)
docs/                          architecture.svg · lineage.svg
```

## Tech stack

**Pipeline:** Python 3.12 · uv · polars · Pandera (polars engine) · DuckDB + Parquet · Dagster.
**Web:** Next.js (App Router) · deck.gl `ScatterplotLayer` + `DataFilterExtension` · MapLibre GL (no Mapbox token) · Observable Plot · DuckDB-WASM.

## Testing & CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push: `ruff` + `pytest` (transforms, strict contract, dedup/accounting, all on the committed fixture so CI is offline) and the web `tsc` typecheck + Vitest + `next build`.

## Deploy

The explorer is Vercel-ready and self-contained: the published Parquet (~900 KB) is committed to `web/public/data/`, the basemap needs no token, and DuckDB-WASM loads from the jsDelivr CDN. Point Vercel at `web/`. (Not auto-deployed here — that needs your account.)

## Citation & license

Code is MIT ([`LICENSE`](LICENSE)). The AADR data is redistributed under its Harvard Dataverse terms. Please cite:

> Mallick S, Micco A, Mah M, Ringbauer H, Lazaridis I, Olalde I, Patterson N, Reich D (2024). *The Allen Ancient DNA Resource (AADR): A curated compendium of ancient human genomes.* Scientific Data 11, 182. https://doi.org/10.1038/s41597-024-03031-7 — dataset DOI https://doi.org/10.7910/DVN/FFIDCW

**And cite the original source publication of any individual sample you rely on**, not just the AADR compendium.
