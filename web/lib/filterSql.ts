// Pure SQL predicate builder (no DuckDB import, so it is unit-testable in Node).
import type { Filters } from "./types";

/** Escape a string literal for SQL (client-side local DuckDB; escape to avoid breakage). */
export function lit(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

/** Build the WHERE clause shared by the map, histogram, and counts. */
export function buildWhere(f: Filters): string {
  const c: string[] = [];
  if (!f.includePresentDay) c.push("is_present_day = false");
  if (!f.includeOutliers) c.push("is_outlier = false");
  if (f.qc.length) c.push(`qc_bucket IN (${f.qc.map(lit).join(", ")})`);
  if (f.sex.length) c.push(`molecular_sex IN (${f.sex.map(lit).join(", ")})`);
  if (f.isoA3) c.push(`iso_a3 = ${lit(f.isoA3)}`);
  if (f.period) c.push(`period = ${lit(f.period)}`);
  if (f.minSnps > 0) c.push(`n_snps_1240k >= ${Math.floor(f.minSnps)}`);
  if (f.yHap.trim()) {
    const p = `${f.yHap.trim()}%`;
    c.push(`(y_hap_terminal LIKE ${lit(p)} OR y_hap_isogg LIKE ${lit(p)})`);
  }
  if (f.mtHap.trim()) c.push(`mt_hap LIKE ${lit(`${f.mtHap.trim()}%`)}`);
  return c.length ? `WHERE ${c.join(" AND ")}` : "";
}
