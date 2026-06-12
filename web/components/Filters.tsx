"use client";

import type { FacetValues, Filters } from "../lib/types";

interface FiltersProps {
  facets: FacetValues;
  filters: Filters;
  onChange: (f: Filters) => void;
  counts: { total: number; mapped: number };
}

const QC_ALL = ["PASS", "QUESTIONABLE", "CRITICAL", "OTHER"];
const SEX_ALL = ["M", "F", "U"];

function toggle<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
      <div className="label">{label}</div>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  background: "rgba(236,225,205,0.03)",
  border: "1px solid var(--border)",
  borderRadius: 3,
  padding: "8px 10px",
  fontSize: 12.5,
  color: "var(--text)",
};

export default function FilterPanel({ facets, filters, onChange, counts }: FiltersProps) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  const Pill = ({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) => (
    <button
      onClick={onClick}
      style={{
        padding: "5px 11px",
        borderRadius: 2,
        fontSize: 11,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
        background: active ? "var(--accent-soft)" : "rgba(236,225,205,0.02)",
        color: active ? "var(--accent)" : "var(--text-dim)",
        transition: "border-color .18s, color .18s, background .18s",
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <div
          style={{
            fontFamily: "var(--display)",
            fontSize: 42,
            lineHeight: 0.92,
            letterSpacing: "-0.03em",
            color: "var(--text)",
            fontVariantNumeric: "lining-nums",
          }}
        >
          {counts.total.toLocaleString()}
        </div>
        <div className="label" style={{ marginTop: 7 }}>
          individuals · {counts.mapped.toLocaleString()} mapped
        </div>
      </div>

      <Section label="Quality (ASSESSMENT)">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {QC_ALL.map((q) => (
            <Pill key={q} active={filters.qc.includes(q)} label={q} onClick={() => set({ qc: toggle(filters.qc, q) })} />
          ))}
        </div>
      </Section>

      <Section label="Molecular sex">
        <div style={{ display: "flex", gap: 6 }}>
          {SEX_ALL.map((s) => (
            <Pill key={s} active={filters.sex.includes(s)} label={s} onClick={() => set({ sex: toggle(filters.sex, s) })} />
          ))}
        </div>
      </Section>

      <Section label="Country">
        <select
          style={inputStyle}
          value={filters.isoA3 ?? ""}
          onChange={(e) => set({ isoA3: e.target.value || null })}
        >
          <option value="">All countries</option>
          {facets.countries.map((c) => (
            <option key={c.isoA3} value={c.isoA3}>
              {c.name ?? c.isoA3} ({c.n})
            </option>
          ))}
        </select>
      </Section>

      <Section label="Period (parsed from Group ID)">
        <select style={inputStyle} value={filters.period ?? ""} onChange={(e) => set({ period: e.target.value || null })}>
          <option value="">All periods</option>
          {facets.periods.map((p) => (
            <option key={p.period} value={p.period}>
              {p.period} ({p.n})
            </option>
          ))}
        </select>
      </Section>

      <Section label="Haplogroups (prefix)">
        <div style={{ display: "flex", gap: 8 }}>
          <input
            style={inputStyle}
            placeholder="Y-hap e.g. R1b"
            value={filters.yHap}
            onChange={(e) => set({ yHap: e.target.value })}
          />
          <input
            style={inputStyle}
            placeholder="mt-hap e.g. H"
            value={filters.mtHap}
            onChange={(e) => set({ mtHap: e.target.value })}
          />
        </div>
      </Section>

      <Section label={`Min 1240k SNP coverage: ${filters.minSnps.toLocaleString()}`}>
        <input
          type="range"
          min={0}
          max={facets.snpMax}
          step={1000}
          value={filters.minSnps}
          onChange={(e) => set({ minSnps: +e.target.value })}
          style={{ width: "100%", accentColor: "var(--accent)" }}
        />
      </Section>

      <Section label="Include">
        <label style={{ display: "flex", gap: 8, fontSize: 13, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={filters.includePresentDay}
            onChange={(e) => set({ includePresentDay: e.target.checked })}
            style={{ accentColor: "var(--accent)" }}
          />
          Present-day reference samples
        </label>
        <label style={{ display: "flex", gap: 8, fontSize: 13, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={filters.includeOutliers}
            onChange={(e) => set({ includeOutliers: e.target.checked })}
            style={{ accentColor: "var(--danger)" }}
          />
          Flagged outliers (<span style={{ color: "var(--danger)" }}>Ignore_</span> / QC)
        </label>
      </Section>
    </div>
  );
}
