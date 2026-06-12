# AADR Explorer — pipeline

Dagster pipeline that turns the pinned AADR v62 `.anno` metadata into a validated
DuckDB/Parquet analytical store. See the repo root `README.md` for the full story.

```bash
uv sync --extra dev
uv run dagster asset materialize --select '*' --partition v62.0.p1 -m aadr_explorer.defs
uv run dagster dev -m aadr_explorer.defs     # lineage UI at http://localhost:3000
uv run pytest
```

Assets: `raw_anno → parsed_anno → cleaned_individuals → {dropped_versions, geo_audit, analytical_store, web_export}`.
Every asset has ≥1 check; `cleaned_individuals` is validated by the Pandera contract in `aadr_explorer/contracts.py`.
