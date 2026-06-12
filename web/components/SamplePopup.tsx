"use client";

import { formatYear } from "../lib/colorRamp";
import type { SampleRow } from "../lib/types";

function doiUrl(doi: string | null): string | null {
  if (!doi) return null;
  const d = doi.replace(/^doi:/i, "").trim();
  if (!d || d === "..") return null;
  return d.startsWith("http") ? d : `https://doi.org/${d}`;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "" || value === "..") return null;
  return (
    <div style={{ display: "flex", gap: 8, fontSize: 12.5, lineHeight: 1.5 }}>
      <span style={{ color: "var(--text-faint)", minWidth: 96, flexShrink: 0 }}>{label}</span>
      <span className="mono" style={{ wordBreak: "break-word" }}>{value}</span>
    </div>
  );
}

export default function SamplePopup({ row, onClose }: { row: SampleRow; onClose: () => void }) {
  const doi = doiUrl(row.doi);
  const qcColor =
    row.qc_bucket === "PASS" ? "var(--ok)" : row.qc_bucket === "CRITICAL" ? "var(--danger)" : "var(--accent-2)";

  return (
    <div
      className="panel"
      style={{
        position: "absolute",
        bottom: 18,
        right: 18,
        width: 340,
        maxHeight: "62vh",
        overflowY: "auto",
        padding: 16,
        zIndex: 20,
        boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700 }} className="mono">{row.genetic_id}</div>
          <div className="dim" style={{ fontSize: 12 }}>{row.population_label ?? row.group_id}</div>
        </div>
        <button
          onClick={onClose}
          style={{ background: "transparent", border: "none", color: "var(--text-dim)", fontSize: 18, lineHeight: 1 }}
          aria-label="Close"
        >
          ×
        </button>
      </div>

      <div style={{ display: "flex", gap: 6, margin: "10px 0 14px", flexWrap: "wrap" }}>
        <span className="chip" style={{ color: "var(--accent)" }}>{formatYear(row.year_ce)}</span>
        <span className="chip" style={{ color: qcColor }}>{row.qc_bucket}</span>
        <span className="chip">{row.molecular_sex}</span>
        {row.is_outlier && <span className="chip" style={{ color: "var(--danger)" }}>outlier</span>}
        <span className="chip">{row.date_provenance}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Field label="Culture" value={row.culture} />
        <Field label="Period" value={row.period} />
        <Field label="Country" value={row.country_name} />
        <Field label="Region" value={row.region} />
        <Field label="Locality" value={row.locality} />
        <Field label="Full date" value={row.full_date} />
        <Field label="Y-hap" value={row.y_hap_terminal ?? row.y_hap_isogg} />
        <Field label="mt-hap" value={row.mt_hap} />
        <Field label="1240k SNPs" value={row.n_snps_1240k?.toLocaleString()} />
        <Field label="Coords" value={`${row.lat.toFixed(3)}, ${row.lon.toFixed(3)}`} />
      </div>

      <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)", fontSize: 12.5 }}>
        <Field label="Publication" value={row.publication} />
        {doi ? (
          <div style={{ display: "flex", gap: 8, fontSize: 12.5, marginTop: 4 }}>
            <span style={{ color: "var(--text-faint)", minWidth: 96 }}>DOI</span>
            <a href={doi} target="_blank" rel="noreferrer">{doi.replace("https://doi.org/", "")}</a>
          </div>
        ) : null}
        <Field label="Repository" value={row.repository} />
      </div>
      <div className="dim" style={{ fontSize: 11, marginTop: 12, lineHeight: 1.4 }}>
        Cite the original source publication for this sample, not just the AADR compendium.
      </div>
    </div>
  );
}
