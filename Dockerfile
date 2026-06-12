# Deterministic, reproducible run of the AADR pipeline.
# Build context = repo root. Produces the analytical store + web artifacts.
#
#   docker build -t aadr-pipeline .
#   docker run --rm -v "$PWD/web/public/data:/app/web/public/data" aadr-pipeline
#
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

WORKDIR /app
ENV UV_LINK_MODE=copy

# Layer deps first for caching.
COPY pipeline/pyproject.toml pipeline/uv.lock /app/pipeline/
WORKDIR /app/pipeline
RUN uv sync --extra dev --frozen --no-install-project

# Now the source + reference data + pinned manifest + fixture.
COPY pipeline/ /app/pipeline/
RUN uv sync --extra dev --frozen
RUN mkdir -p /app/web/public/data /app/pipeline/.dagster_home

ENV DAGSTER_HOME=/app/pipeline/.dagster_home

# Materialize the whole DAG (downloads the pinned .anno, checksum-verified).
ENTRYPOINT ["uv", "run", "dagster", "asset", "materialize", \
  "--select", "*", "--partition", "v62.0.p1", "-m", "aadr_explorer.defs"]
