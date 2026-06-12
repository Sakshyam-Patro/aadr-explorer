import { buildWhere } from "./filterSql";
import { queryRows } from "./duckdb";
import type { FacetValues, Filters, HistogramBin, SampleRow } from "./types";

export { buildWhere };

const POINT_COLS = `genetic_id, master_key, lon, lat,
  CAST(year_ce AS INTEGER) AS year_ce, qc_bucket, is_outlier, molecular_sex, period, culture,
  population_label, group_id, country_name, region, y_hap_terminal, y_hap_isogg, mt_hap,
  CAST(n_snps_1240k AS INTEGER) AS n_snps_1240k, date_provenance, full_date, publication, doi,
  repository, locality`;

/** Map points (only rows with coordinates), filtered by the facet selection. */
export async function queryMapPoints(f: Filters): Promise<SampleRow[]> {
  const where = buildWhere(f);
  const geo = where ? `${where} AND lat IS NOT NULL AND lon IS NOT NULL` : "WHERE lat IS NOT NULL AND lon IS NOT NULL";
  return queryRows<SampleRow>(`SELECT ${POINT_COLS} FROM individuals ${geo}`);
}

/** Year histogram over the filtered set (includes rows without coordinates). */
export async function queryHistogram(f: Filters, binSize = 250): Promise<HistogramBin[]> {
  const where = buildWhere(f);
  return queryRows<HistogramBin>(
    `SELECT CAST(floor(year_ce / ${binSize}) * ${binSize} AS INTEGER) AS bin,
            CAST(count(*) AS INTEGER) AS n
     FROM individuals ${where}
     GROUP BY 1 ORDER BY 1`,
  );
}

/** Count of currently-filtered individuals (and how many have coordinates). */
export async function queryCounts(f: Filters): Promise<{ total: number; mapped: number }> {
  const where = buildWhere(f);
  const rows = await queryRows<{ total: number; mapped: number }>(
    `SELECT CAST(count(*) AS INTEGER) AS total,
            CAST(count(*) FILTER (WHERE lat IS NOT NULL) AS INTEGER) AS mapped
     FROM individuals ${where}`,
  );
  return rows[0] ?? { total: 0, mapped: 0 };
}

/** Distinct facet values + extents for populating the filter controls. */
export async function queryFacets(): Promise<FacetValues> {
  const [countries, periods, qc, extent] = await Promise.all([
    queryRows<{ isoA3: string; name: string; n: number }>(
      `SELECT iso_a3 AS isoA3, any_value(country_name) AS name, CAST(count(*) AS INTEGER) AS n
       FROM individuals WHERE iso_a3 IS NOT NULL AND is_present_day = false
       GROUP BY iso_a3 ORDER BY n DESC`,
    ),
    queryRows<{ period: string; n: number }>(
      `SELECT period, CAST(count(*) AS INTEGER) AS n
       FROM individuals WHERE period IS NOT NULL AND is_present_day = false
       GROUP BY period ORDER BY n DESC`,
    ),
    queryRows<{ bucket: string; n: number }>(
      `SELECT qc_bucket AS bucket, CAST(count(*) AS INTEGER) AS n
       FROM individuals GROUP BY qc_bucket ORDER BY n DESC`,
    ),
    queryRows<{ mn: number; mx: number; snpmax: number }>(
      `SELECT CAST(min(year_ce) AS INTEGER) AS mn, CAST(max(year_ce) AS INTEGER) AS mx,
              CAST(max(n_snps_1240k) AS INTEGER) AS snpmax
       FROM individuals WHERE is_present_day = false`,
    ),
  ]);
  const e = extent[0] ?? { mn: -110000, mx: 1950, snpmax: 1200000 };
  return {
    countries,
    periods,
    qc,
    yearExtent: [e.mn, e.mx],
    snpMax: e.snpmax,
  };
}

export interface SqlResult {
  columns: string[];
  rows: Record<string, unknown>[];
  error?: string;
  elapsedMs?: number;
}

/** Run an arbitrary user query for the SQL console (read-only DuckDB, capped rows). */
export async function runUserSQL(sql: string, limit = 500): Promise<SqlResult> {
  const t0 = performance.now();
  try {
    const rows = await queryRows(sql);
    const elapsedMs = Math.round(performance.now() - t0);
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { columns, rows: rows.slice(0, limit), elapsedMs };
  } catch (err) {
    return { columns: [], rows: [], error: err instanceof Error ? err.message : String(err) };
  }
}
