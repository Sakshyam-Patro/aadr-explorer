"use client";

import { useState } from "react";

import { runUserSQL, type SqlResult } from "../lib/queries";

const EXAMPLES: { label: string; sql: string }[] = [
  {
    label: "Top 12 countries by ancient samples",
    sql: "SELECT country_name, count(*) AS n\nFROM individuals\nWHERE is_present_day = false AND country_name IS NOT NULL\nGROUP BY 1 ORDER BY n DESC\nLIMIT 12;",
  },
  {
    label: "Samples per millennium",
    sql: "SELECT (year_ce // 1000) * 1000 AS millennium_ce, count(*) AS n\nFROM individuals\nWHERE is_present_day = false\nGROUP BY 1 ORDER BY 1;",
  },
  {
    label: "Most common Y-haplogroups (PASS)",
    sql: "SELECT y_hap_terminal, count(*) AS n\nFROM individuals\nWHERE qc_bucket = 'PASS' AND y_hap_terminal IS NOT NULL\nGROUP BY 1 ORDER BY n DESC LIMIT 15;",
  },
  {
    label: "Radiocarbon vs context by region",
    sql: "SELECT region, date_provenance, count(*) AS n\nFROM individuals\nWHERE region IS NOT NULL\nGROUP BY 1, 2 ORDER BY region, n DESC;",
  },
];

export default function SqlConsole() {
  const [sql, setSql] = useState(EXAMPLES[0].sql);
  const [result, setResult] = useState<SqlResult | null>(null);
  const [running, setRunning] = useState(false);

  const run = async () => {
    setRunning(true);
    setResult(await runUserSQL(sql));
    setRunning(false);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, height: "100%" }}>
      <div className="dim" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
        Live SQL against the published Parquet, in your browser via{" "}
        <span style={{ color: "var(--accent)" }}>DuckDB-WASM</span>. The{" "}
        <span className="mono">individuals</span> table is the same analytical store the map reads.
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {EXAMPLES.map((e) => (
          <button
            key={e.label}
            onClick={() => setSql(e.sql)}
            style={{
              fontSize: 11.5,
              padding: "4px 9px",
              borderRadius: 7,
              border: "1px solid var(--border)",
              background: "rgba(255,255,255,0.02)",
              color: "var(--text-dim)",
            }}
          >
            {e.label}
          </button>
        ))}
      </div>

      <textarea
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
        }}
        spellCheck={false}
        rows={7}
        className="mono"
        style={{
          width: "100%",
          background: "#0e0a06",
          border: "1px solid var(--border)",
          borderRadius: 3,
          padding: 13,
          fontSize: 12.5,
          color: "var(--text)",
          resize: "vertical",
          lineHeight: 1.6,
        }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button
          onClick={run}
          disabled={running}
          style={{
            padding: "8px 18px",
            borderRadius: 2,
            border: "none",
            background: "var(--accent)",
            color: "#0b0907",
            fontWeight: 600,
            fontSize: 11,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            opacity: running ? 0.6 : 1,
          }}
        >
          {running ? "Running…" : "Run ⌘⏎"}
        </button>
        {result && !result.error && (
          <span className="dim" style={{ fontSize: 12 }}>
            {result.rows.length} rows · {result.elapsedMs} ms
          </span>
        )}
      </div>

      {result?.error && (
        <div className="mono" style={{ color: "var(--danger)", fontSize: 12.5, whiteSpace: "pre-wrap" }}>
          {result.error}
        </div>
      )}

      {result && !result.error && result.columns.length > 0 && (
        <div style={{ overflow: "auto", border: "1px solid var(--border)", borderRadius: 10, flex: 1 }}>
          <table className="mono" style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
            <thead>
              <tr>
                {result.columns.map((c) => (
                  <th
                    key={c}
                    style={{
                      textAlign: "left",
                      padding: "7px 10px",
                      position: "sticky",
                      top: 0,
                      background: "#161009",
                      borderBottom: "1px solid var(--border-strong)",
                      color: "var(--accent)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr key={i} style={{ borderBottom: "1px solid rgba(125,145,185,0.08)" }}>
                  {result.columns.map((c) => (
                    <td key={c} style={{ padding: "6px 10px", whiteSpace: "nowrap" }}>
                      {row[c] === null || row[c] === undefined ? (
                        <span style={{ color: "var(--text-faint)" }}>·</span>
                      ) : (
                        String(row[c])
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
