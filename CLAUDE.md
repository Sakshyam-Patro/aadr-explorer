# CLAUDE.md — AADR Explorer

Interactive map+timeline explorer over the Allen Ancient DNA Resource (AADR v62), backed by a Dagster pipeline. Two parts: `pipeline/` (Python) and `web/` (Next.js).

## Stack
- **Pipeline:** Python 3.12, [uv], **polars** (transform), **pandera** (data contract, polars engine), **DuckDB** + Parquet (analytical store), **Dagster** (assets + asset checks + version partitions).
- **Web:** Next.js (App Router, TS), **deck.gl** ScatterplotLayer over **MapLibre GL** (no Mapbox token), **DataFilterExtension** (GPU time filter), **Observable Plot** (histogram), **DuckDB-WASM** (in-browser SQL).

## How to run
```bash
# Pipeline (from repo root). One command, idempotent:
make repro                 # uv sync + materialize all Dagster assets -> publishes web/public/data/*

# Dagster UI (lineage graph + asset checks):
make ui                    # dagster dev  (http://localhost:3000)

# Tests:
make test                  # uv run pytest  (offline: uses pipeline/fixtures/sample.anno)

# Web app:
cd web && npm install && npm run dev    # http://localhost:3000  (use PORT=3001 if Dagster is up)
```

## Gotchas
- Don't run `npm run build` while `npm run dev` is live — the production build overwrites the dev server's `.next` chunks and you'll see `Cannot find module './NNN.js'`. Fix: `rm -rf web/.next` and restart dev.
- The live Dagster UI (`make ui`) renders the lineage graph; a headless browser can stall on its GraphQL views — `docs/lineage.svg` mirrors it.

## Conventions
- **Pinned data only.** AADR v62 = Dataverse file id `13994492`, SHA-256-verified. Never download genotype (`.geno`) files. See `.claude/memory/decisions.md`.
- **Verbatim `.anno` header** lives in `pipeline/aadr_explorer/columns.py` (42 columns) — the single source of truth. The parser reconciles the live header against it and fails loud on drift.
- **Derive, don't hardcode** counts (e.g. 13,571 ancient is computed via the present-day filter).
- Transforms are pure functions in `pipeline/aadr_explorer/transforms/`, unit-tested in `pipeline/tests/`.
- `culture`/`population` is an interpretation layer parsed from `Group ID`; QC is bucketed from `ASSESSMENT`. Both surfaced with caveats. AADR has **no** admixture/PCA — the app never implies otherwise.

## Key files
- `pipeline/aadr_explorer/defs.py` — Dagster `Definitions`.
- `pipeline/aadr_explorer/assets/` — download → parse → clean → publish.
- `pipeline/aadr_explorer/contracts.py` — Pandera contract (`IndividualsContract`).
- `web/lib/duckdb.ts`, `web/lib/queries.ts` — in-browser data layer.
- `web/components/` — MapView, TimeSlider, Filters, TimelineHistogram, SamplePopup, SqlConsole.
