"""Dagster code location entrypoint. ``[tool.dagster] module_name`` points here."""

from __future__ import annotations

from dagster import Definitions

from .assets import ALL_ASSETS, ALL_CHECKS

defs = Definitions(assets=ALL_ASSETS, asset_checks=ALL_CHECKS)
