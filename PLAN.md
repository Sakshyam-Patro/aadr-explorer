# PLAN — AADR Explorer execution plan

Working plan (full design in `.claude/plans/` and `SPEC.md`). Build order, each a logical commit:

1. **Scaffold** — repo, `.gitignore`, LICENSE, SPEC/PLAN/CLAUDE, memory. ✅
2. **Python env** — `pipeline/pyproject.toml` (uv), Dagster project skeleton, resources.
3. **Download asset** — pinned Dataverse id `13994492`, SHA-256 gate (idempotent), pinned manifest, `fixtures/sample.anno`.
4. **Parse asset** — polars TSV read; reconcile live header vs the 42 verbatim names (`columns.py`); type columns; `..`→null.
5. **Clean asset + transforms** — dates (BP→`year_ce`, provenance), geo (ISO-3166 + backfill), culture (Group ID), QC (ASSESSMENT bucket), dedup (max SNPs per Master ID); + dropped/geo audits.
6. **Contract** — Pandera `IndividualsContract` (strict) as asset check + pytest.
7. **Publish assets** — DuckDB (spatial best-effort) + Parquet + compact web Parquet + `pipeline_stats.json`.
8. **Verifier subagent #1 (pipeline)** vs SPEC → fix gaps.
9. **Web scaffold** — Next.js + DuckDB-WASM data layer (`lib/duckdb.ts`, `queries.ts`).
10. **Map + time** — MapLibre dark + deck.gl ScatterplotLayer + DataFilterExtension + auto-play.
11. **Filters + histogram + popups** — facets as SQL predicates, Observable Plot, picking popups.
12. **SQL console + /pipeline page** — DuckDB-WASM console; lineage + contract excerpt + live counts.
13. **Verifier subagent #2 (front end)** vs SPEC → fix gaps.
14. **CI + Docker + README** — GitHub Actions (pytest + contract + web build), Dockerfile, README with diagrams + DAG screenshot + citation; finalize CLAUDE.md/memory.
15. **Verifier subagent #3 (whole repo)** vs all 9 success criteria → fix → final verification.

## Verification per criterion
See `SPEC.md` success criteria 1–9. Each is checked by a real tool result: `make repro`, `uv run pytest`, Dagster asset-check status, DuckDB count queries, and Next.js preview snapshots/screenshots.
