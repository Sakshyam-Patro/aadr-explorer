"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface ContractField {
  column: string;
  type: string;
  nullable: boolean;
  checks: string;
}
interface Stats {
  release: string;
  aadr_release_date: string;
  source: { dataverse_doi: string; dataverse_file_id: number; sha256: string; size_bytes: number; primary_url: string };
  counts: Record<string, number | Record<string, number>>;
  geography: { distinct_countries: number; distinct_regions: number };
  time_span_ce: { min: number; max: number };
  duckdb: Record<string, unknown>;
  contract: ContractField[];
}

const ASSETS = [
  { id: "raw_anno", kind: "download", checks: ["sha256 == pinned"], group: "ingest" },
  { id: "parsed_anno", kind: "polars", checks: ["42 cols", "header reconciles"], group: "ingest" },
  { id: "cleaned_individuals", kind: "polars", checks: ["Pandera contract", "master_key unique"], group: "transform" },
  { id: "dropped_versions", kind: "polars", checks: ["kept + dropped == parsed"], group: "transform" },
  { id: "geo_audit", kind: "polars", checks: ["captures all missing"], group: "transform" },
  { id: "analytical_store", kind: "duckdb", checks: ["rowcount == cleaned"], group: "publish" },
  { id: "web_export", kind: "parquet", checks: ["rows + stats valid"], group: "publish" },
];

export default function PipelinePage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/data/pipeline_stats.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setStats)
      .catch((e) => setErr(String(e)));
  }, []);

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 24px 80px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <Link href="/" className="dim" style={{ fontSize: 13 }}>← Back to the explorer</Link>
        <span className="dim" style={{ fontSize: 12.5 }}>AADR Explorer · data-engineering pipeline</span>
      </header>

      <h1 style={{ fontSize: 30, margin: "0 0 8px" }}>
        From a raw <span className="mono" style={{ color: "var(--accent)" }}>.anno</span> file to a validated store
      </h1>
      <p className="dim" style={{ fontSize: 15, lineHeight: 1.6, maxWidth: 760, marginTop: 0 }}>
        A Dagster pipeline ingests the pinned Allen Ancient DNA Resource v62 metadata, validates it against a
        strict Pandera contract, and publishes the DuckDB/Parquet store this very app reads. Every stage is an
        observable asset with its own checks.
      </p>

      <Section title="Lineage">
        <LineageGraph />
        <p className="dim" style={{ fontSize: 12.5, marginTop: 10 }}>
          Version-partitioned, idempotent (checksum-gated download), every asset carries ≥1 check. Run{" "}
          <span className="mono">make ui</span> for the live Dagster graph.
        </p>
      </Section>

      <Section title="Live counts (from the last pipeline run)">
        {err && <div className="mono" style={{ color: "var(--danger)", fontSize: 13 }}>Could not load pipeline_stats.json: {err}</div>}
        {stats && <Counts stats={stats} />}
      </Section>

      <Section title="Data contract (Pandera, strict)">
        <p className="dim" style={{ fontSize: 13, marginTop: 0 }}>
          Excerpt of the versioned schema enforced as a Dagster asset check and a CI test. Full contract:{" "}
          <span className="mono">pipeline/aadr_explorer/contracts.py</span> (39 columns).
        </p>
        {stats && <ContractTable fields={stats.contract} />}
      </Section>

      <Section title="Reproducibility & caveats">
        <ul className="dim" style={{ fontSize: 13.5, lineHeight: 1.7, maxWidth: 820 }}>
          <li>
            <b style={{ color: "var(--text)" }}>Pinned, not “latest.”</b> The Dataverse DOI resolves to the latest
            release; we pin file id{" "}
            <span className="mono">{stats?.source.dataverse_file_id ?? "13994492"}</span> (AADR v62.0.p1) and verify
            its SHA-256.
          </li>
          <li>
            <b style={{ color: "var(--text)" }}>Culture is interpretive.</b> Parsed best-effort from{" "}
            <span className="mono">Group ID</span>; not authoritative taxonomy.
          </li>
          <li>
            <b style={{ color: "var(--text)" }}>Metadata only.</b> The AADR has no admixture / PCA / ancestry
            components. We never imply otherwise.
          </li>
          <li>
            <b style={{ color: "var(--text)" }}>Nothing dropped silently.</b> Deduped versions and unmapped geography
            go to traceable audit tables.
          </li>
        </ul>
        <Citation />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 34 }}>
      <h2 style={{ fontSize: 16, marginBottom: 14, color: "var(--text)" }}>{title}</h2>
      {children}
    </section>
  );
}

function LineageGraph() {
  const groups = ["ingest", "transform", "publish"];
  const colors: Record<string, string> = { ingest: "var(--violet)", transform: "var(--accent)", publish: "var(--accent-2)" };
  return (
    <div style={{ display: "flex", gap: 18, overflowX: "auto", paddingBottom: 6 }}>
      {groups.map((g, gi) => (
        <div key={g} style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: colors[g] }}>{g}</div>
            {ASSETS.filter((a) => a.group === g).map((a) => (
              <div key={a.id} className="panel" style={{ padding: "10px 13px", minWidth: 190, borderColor: "var(--border-strong)" }}>
                <div className="mono" style={{ fontSize: 13, color: "var(--text)" }}>{a.id}</div>
                <div style={{ display: "flex", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
                  <span className="chip" style={{ fontSize: 10, padding: "1px 7px", color: colors[g] }}>{a.kind}</span>
                </div>
                {a.checks.map((c) => (
                  <div key={c} className="dim" style={{ fontSize: 10.5, marginTop: 3 }}>✓ {c}</div>
                ))}
              </div>
            ))}
          </div>
          {gi < groups.length - 1 && <span style={{ color: "var(--text-faint)", fontSize: 22 }}>→</span>}
        </div>
      ))}
    </div>
  );
}

function Counts({ stats }: { stats: Stats }) {
  const c = stats.counts as Record<string, number>;
  const qc = stats.counts.by_qc as Record<string, number>;
  const cards: [string, string][] = [
    ["Raw rows", c.raw_data_rows?.toLocaleString()],
    ["Deduped individuals", c.deduped_individuals?.toLocaleString()],
    ["Dropped duplicate versions", c.dropped_duplicate_versions?.toLocaleString()],
    ["Ancient individuals", c.ancient_individuals?.toLocaleString()],
    ["Present-day", c.present_day_individuals?.toLocaleString()],
    ["Coords missing / backfilled", `${c.coords_missing?.toLocaleString()} / ${c.coords_backfilled?.toLocaleString()}`],
    ["ISO mapped / unmapped", `${c.iso_mapped?.toLocaleString()} / ${c.iso_unmapped?.toLocaleString()}`],
    ["Flagged outliers", c.flagged_outliers?.toLocaleString()],
  ];
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
        {cards.map(([k, v]) => (
          <div key={k} className="panel" style={{ padding: 14 }}>
            <div style={{ fontSize: 21, fontWeight: 700 }}>{v ?? "—"}</div>
            <div className="dim" style={{ fontSize: 11.5 }}>{k}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {qc &&
          Object.entries(qc).map(([k, v]) => (
            <span key={k} className="chip">
              {k}: <b style={{ color: "var(--text)" }}>{v.toLocaleString()}</b>
            </span>
          ))}
        <span className="chip">countries: <b style={{ color: "var(--text)" }}>{stats.geography.distinct_countries}</b></span>
      </div>
    </>
  );
}

function ContractTable({ fields }: { fields: ContractField[] }) {
  return (
    <div className="panel" style={{ overflow: "hidden" }}>
      <table className="mono" style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border-strong)" }}>
            {["column", "type", "nullable", "checks"].map((h) => (
              <th key={h} style={{ textAlign: "left", padding: "9px 14px", color: "var(--accent)" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.column} style={{ borderBottom: "1px solid rgba(125,145,185,0.08)" }}>
              <td style={{ padding: "7px 14px", color: "var(--text)" }}>{f.column}</td>
              <td style={{ padding: "7px 14px", color: "var(--text-dim)" }}>{f.type}</td>
              <td style={{ padding: "7px 14px", color: f.nullable ? "var(--text-faint)" : "var(--accent-2)" }}>
                {f.nullable ? "nullable" : "required"}
              </td>
              <td style={{ padding: "7px 14px", color: "var(--text-dim)" }}>{f.checks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Citation() {
  return (
    <div className="panel" style={{ padding: 16, marginTop: 14, fontSize: 12.5, lineHeight: 1.6 }}>
      <div className="dim">Cite the AADR:</div>
      Mallick S, Micco A, Mah M, Ringbauer H, Lazaridis I, Olalde I, Patterson N, Reich D (2024).{" "}
      <i>The Allen Ancient DNA Resource (AADR): A curated compendium of ancient human genomes.</i> Scientific Data 11,
      182. <a href="https://doi.org/10.1038/s41597-024-03031-7" target="_blank" rel="noreferrer">10.1038/s41597-024-03031-7</a>{" "}
      · dataset <a href="https://doi.org/10.7910/DVN/FFIDCW" target="_blank" rel="noreferrer">10.7910/DVN/FFIDCW</a>.
      <div className="dim" style={{ marginTop: 6 }}>And always cite the original source publication of any individual sample.</div>
    </div>
  );
}
