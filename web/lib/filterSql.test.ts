import { describe, expect, it } from "vitest";

import { buildWhere, lit } from "./filterSql";
import { DEFAULT_FILTERS, type Filters } from "./types";

describe("lit", () => {
  it("escapes single quotes", () => {
    expect(lit("O'Brien")).toBe("'O''Brien'");
  });
});

describe("buildWhere", () => {
  it("default filters exclude present-day and outliers, keep PASS", () => {
    const w = buildWhere(DEFAULT_FILTERS);
    expect(w).toContain("is_present_day = false");
    expect(w).toContain("is_outlier = false");
    expect(w).toContain("qc_bucket IN ('PASS')");
  });

  it("includePresentDay drops the present-day predicate", () => {
    const f: Filters = { ...DEFAULT_FILTERS, includePresentDay: true };
    expect(buildWhere(f)).not.toContain("is_present_day");
  });

  it("country + period + min SNP coverage compose with AND", () => {
    const f: Filters = { ...DEFAULT_FILTERS, isoA3: "HUN", period: "Bronze Age", minSnps: 50000 };
    const w = buildWhere(f);
    expect(w).toContain("iso_a3 = 'HUN'");
    expect(w).toContain("period = 'Bronze Age'");
    expect(w).toContain("n_snps_1240k >= 50000");
    expect(w.split(" AND ").length).toBeGreaterThanOrEqual(5);
  });

  it("haplogroup inputs become prefix LIKE matches across both Y notations", () => {
    const f: Filters = { ...DEFAULT_FILTERS, yHap: "R1b", mtHap: "H" };
    const w = buildWhere(f);
    expect(w).toContain("y_hap_terminal LIKE 'R1b%'");
    expect(w).toContain("y_hap_isogg LIKE 'R1b%'");
    expect(w).toContain("mt_hap LIKE 'H%'");
  });

  it("empty selection (everything included) yields no WHERE", () => {
    const f: Filters = {
      qc: [],
      sex: [],
      includePresentDay: true,
      includeOutliers: true,
      isoA3: null,
      period: null,
      yHap: "",
      mtHap: "",
      minSnps: 0,
    };
    expect(buildWhere(f)).toBe("");
  });
});
