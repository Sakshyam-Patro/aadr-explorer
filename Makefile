# AADR Explorer — one-command workflows.
# `make repro` reproduces the whole pipeline from a clean checkout (idempotent).

UV ?= uv
PIPELINE_DIR := pipeline
PARTITION ?= v62.0.p1
DAGSTER_HOME_ABS := $(abspath $(PIPELINE_DIR)/.dagster_home)

.PHONY: help repro ui test lint fmt web-install web-dev web-build clean

help:
	@echo "Targets:"
	@echo "  repro        Download pinned AADR v62 + build the analytical store (idempotent)"
	@echo "  ui           Launch the Dagster lineage UI (http://localhost:3000)"
	@echo "  test         Run the pytest suite (offline; uses the committed fixture)"
	@echo "  lint         ruff check + format check"
	@echo "  web-install  npm install in web/"
	@echo "  web-dev      Run the Next.js explorer (http://localhost:3000)"
	@echo "  web-build    Production build of the Next.js explorer"

repro:
	cd $(PIPELINE_DIR) && $(UV) sync --extra dev
	cd $(PIPELINE_DIR) && DAGSTER_HOME=$(DAGSTER_HOME_ABS) $(UV) run dagster asset materialize \
		--select '*' --partition $(PARTITION) -m aadr_explorer.defs

ui:
	cd $(PIPELINE_DIR) && DAGSTER_HOME=$(DAGSTER_HOME_ABS) $(UV) run dagster dev -m aadr_explorer.defs

test:
	cd $(PIPELINE_DIR) && $(UV) run pytest -q

lint:
	cd $(PIPELINE_DIR) && $(UV) run ruff check . && $(UV) run ruff format --check .

fmt:
	cd $(PIPELINE_DIR) && $(UV) run ruff format . && $(UV) run ruff check --fix .

web-install:
	cd web && npm install

web-dev:
	cd web && npm run dev

web-build:
	cd web && npm run build

clean:
	rm -rf $(PIPELINE_DIR)/data/intermediate $(PIPELINE_DIR)/data/published $(PIPELINE_DIR)/.dagster_home
