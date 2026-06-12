#!/usr/bin/env bash
# Reproduce the AADR Explorer pipeline end-to-end (idempotent).
# Equivalent to `make repro`. Downloads only the pinned .anno metadata (no genotype matrix).
set -euo pipefail

PARTITION="${1:-v62.0.p1}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIPELINE_DIR="$ROOT/pipeline"

cd "$PIPELINE_DIR"
export DAGSTER_HOME="$PIPELINE_DIR/.dagster_home"
mkdir -p "$DAGSTER_HOME"

echo "==> uv sync"
uv sync --extra dev

echo "==> materialize all assets (partition: $PARTITION)"
uv run dagster asset materialize --select '*' --partition "$PARTITION" -m aadr_explorer.defs

echo "==> done. Published artifacts:"
ls -la "$PIPELINE_DIR/data/published" 2>/dev/null || true
ls -la "$ROOT/web/public/data" 2>/dev/null || true
