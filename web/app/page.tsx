"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import FilterPanel from "../components/Filters";
import SamplePopup from "../components/SamplePopup";
import SqlConsole from "../components/SqlConsole";
import TimeSlider from "../components/TimeSlider";
import TimelineHistogram from "../components/TimelineHistogram";
import { queryCounts, queryFacets, queryHistogram, queryMapPoints } from "../lib/queries";
import { DEFAULT_FILTERS, type FacetValues, type Filters, type HistogramBin, type SampleRow } from "../lib/types";

const MapView = dynamic(() => import("../components/MapView"), { ssr: false });

const DISPLAY_MIN = -50000; // slider floor (older archaic outliers pin to the start)
const MAX_YEAR = 1950; // includes present-day reference samples
// Color domain is narrower than the slider domain: ~99% of aDNA is post-13,000 BCE,
// so anchoring the ramp there spreads colors across the populated range (older -> violet floor).
const COLOR_EXTENT: [number, number] = [-13000, 1950];
// Slider/filter/axis extent. Module-level constant so the animation loop closes over a
// stable reference (no stale-closure hazard).
const EXTENT: [number, number] = [DISPLAY_MIN, MAX_YEAR];
const ANIM_MS = 16000;

export default function ExplorerPage() {
  const [facets, setFacets] = useState<FacetValues | null>(null);
  const [points, setPoints] = useState<SampleRow[]>([]);
  const [bins, setBins] = useState<HistogramBin[]>([]);
  const [counts, setCounts] = useState({ total: 0, mapped: 0 });
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [win, setWin] = useState<[number, number]>([DISPLAY_MIN, MAX_YEAR]);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<SampleRow | null>(null);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false); // mobile filter sheet
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState("");

  // Initial: load facets (also triggers DuckDB init).
  useEffect(() => {
    (async () => {
      try {
        const f = await queryFacets();
        setFacets(f);
        setStatus("ready");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setStatus("error");
      }
    })();
  }, []);

  // Refetch points + histogram + counts whenever filters change.
  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;
    (async () => {
      const [pts, hist, c] = await Promise.all([
        queryMapPoints(filters),
        queryHistogram(filters, 250),
        queryCounts(filters),
      ]);
      if (cancelled) return;
      setPoints(pts);
      setBins(hist);
      setCounts(c);
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, status]);

  // Time animation: advance the window's end handle, revealing samples over time.
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);
  useEffect(() => {
    if (!playing) return;
    lastRef.current = 0;
    const step = (now: number) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = now - lastRef.current;
      lastRef.current = now;
      setWin(([s, e]) => {
        const inc = ((EXTENT[1] - EXTENT[0]) * dt) / ANIM_MS;
        const ne = e + inc;
        if (ne >= EXTENT[1]) {
          setPlaying(false);
          return [s, EXTENT[1]];
        }
        return [s, ne];
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing]);

  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      if (!p && win[1] >= EXTENT[1] - 1) setWin([win[0], win[0]]); // restart reveal
      return !p;
    });
  }, [win]);

  const resetTime = useCallback(() => {
    setPlaying(false);
    setWin([DISPLAY_MIN, MAX_YEAR]);
  }, []);

  return (
    <div className="app-shell">
      <Header onOpenConsole={() => setConsoleOpen(true)} />

      <div className="app-body">
        <div
          className={`drawer-backdrop${drawerOpen ? " open" : ""}`}
          onClick={() => setDrawerOpen(false)}
          aria-hidden
        />
        <aside
          className={`panel reveal sidebar${drawerOpen ? " open" : ""}`}
          style={{ animationDelay: "0.12s" }}
        >
          <div className="drawer-handle">
            <span className="drawer-grip" />
            <button
              className="nav-btn"
              onClick={() => setDrawerOpen(false)}
              style={{ border: "1px solid var(--border-strong)", background: "var(--accent-soft)", color: "var(--accent)", borderRadius: 2 }}
            >
              View map
            </button>
          </div>
          {facets ? (
            <FilterPanel facets={facets} filters={filters} onChange={setFilters} counts={counts} />
          ) : (
            <div className="dim">Loading facets…</div>
          )}
          <CaveatBox />
        </aside>

        <main className="reveal-fade map-main" style={{ animationDelay: "0.3s" }}>
          {status === "error" ? (
            <ErrorState message={errorMsg} />
          ) : (
            <>
              <MapView
                points={points}
                yearWindow={win}
                colorExtent={COLOR_EXTENT}
                displayMin={DISPLAY_MIN}
                onSelect={setSelected}
              />
              {status === "loading" && <LoadingState />}

              <button className="filters-fab panel" onClick={() => setDrawerOpen(true)}>
                ☰ Filters{counts.total ? ` · ${counts.total.toLocaleString()}` : ""}
              </button>

              <div className="panel map-dock">
                <TimelineHistogram bins={bins} window={win} extent={EXTENT} colorExtent={COLOR_EXTENT} binSize={250} />
                <TimeSliderRow
                  extent={EXTENT}
                  win={win}
                  setWin={setWin}
                  playing={playing}
                  togglePlay={togglePlay}
                  resetTime={resetTime}
                />
              </div>

              {selected && <SamplePopup row={selected} onClose={() => setSelected(null)} />}
            </>
          )}
        </main>
      </div>

      {consoleOpen && (
        <div className="panel sql-panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 19 }}>
              SQL console <span className="label" style={{ marginLeft: 8 }}>DuckDB-WASM</span>
            </h2>
            <button
              onClick={() => setConsoleOpen(false)}
              className="mono"
              style={{ background: "transparent", border: "1px solid var(--border)", borderRadius: 2, color: "var(--text-dim)", padding: "5px 11px", fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase" }}
            >
              Close
            </button>
          </div>
          <div className="sql-body">
            <SqlConsole />
          </div>
        </div>
      )}
    </div>
  );
}

function TimeSliderRow(props: {
  extent: [number, number];
  win: [number, number];
  setWin: (w: [number, number]) => void;
  playing: boolean;
  togglePlay: () => void;
  resetTime: () => void;
}) {
  return (
    <div style={{ marginTop: 4 }}>
      <TimeSlider
        extent={props.extent}
        window={props.win}
        onChange={props.setWin}
        playing={props.playing}
        onTogglePlay={props.togglePlay}
        onReset={props.resetTime}
      />
    </div>
  );
}

const navBtn: React.CSSProperties = {
  padding: "8px 15px",
  borderRadius: 2,
  fontFamily: "var(--mono)",
  fontSize: 11,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
};

function Header({ onOpenConsole }: { onOpenConsole: () => void }) {
  return (
    <header
      className="reveal app-header"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        padding: "15px 26px 14px",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div className="label header-tagline" style={{ marginBottom: 5 }}>
          Allen Ancient DNA Resource · v62.0
        </div>
        <h1 style={{ fontSize: 27, lineHeight: 0.95, letterSpacing: "-0.025em" }}>
          AADR <span style={{ fontStyle: "italic", color: "var(--accent)" }}>Explorer</span>
          <span
            className="serif header-tagline"
            style={{ fontStyle: "italic", fontSize: 15, color: "var(--text-faint)", marginLeft: 14, letterSpacing: 0 }}
          >
            a deep-time atlas
          </span>
        </h1>
      </div>
      <nav style={{ display: "flex", gap: 9, alignItems: "center", flexShrink: 0 }}>
        <button
          onClick={onOpenConsole}
          className="nav-btn"
          style={{
            ...navBtn,
            border: "1px solid var(--border-strong)",
            background: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          SQL console
        </button>
        <Link
          href="/pipeline"
          className="nav-btn"
          style={{ ...navBtn, border: "1px solid var(--border)", color: "var(--text)" }}
        >
          Pipeline ↗
        </Link>
      </nav>
    </header>
  );
}

function CaveatBox() {
  return (
    <div
      className="serif"
      style={{
        marginTop: 22,
        paddingTop: 18,
        borderTop: "1px solid var(--border)",
        fontSize: 13,
        lineHeight: 1.6,
        color: "var(--text-faint)",
        fontStyle: "italic",
      }}
    >
      <span className="label" style={{ display: "block", fontStyle: "normal", marginBottom: 7 }}>
        On reading this map
      </span>
      Culture &amp; period are a best-effort interpretation parsed from{" "}
      <span className="mono" style={{ fontStyle: "normal" }}>Group ID</span>, not authoritative taxonomy.
      The AADR contains genotypes + metadata only — <b style={{ color: "var(--text-dim)" }}>no</b> admixture,
      PCA, or ancestry components. Coverage/QC reflect the AADR{" "}
      <span className="mono" style={{ fontStyle: "normal" }}>ASSESSMENT</span> field.
    </div>
  );
}

function LoadingState() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(6,7,13,0.55)",
        zIndex: 30,
      }}
    >
      <div className="panel" style={{ padding: "18px 26px", textAlign: "center" }}>
        <div style={{ fontSize: 14 }}>Loading the analytical store…</div>
        <div className="dim" style={{ fontSize: 12, marginTop: 6 }}>
          Initializing DuckDB-WASM · reading published Parquet
        </div>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div className="panel" style={{ padding: 24, maxWidth: 460 }}>
        <div style={{ fontSize: 15, color: "var(--danger)", marginBottom: 8 }}>Failed to load data</div>
        <div className="dim mono" style={{ fontSize: 12.5, whiteSpace: "pre-wrap" }}>{message}</div>
        <div className="dim" style={{ fontSize: 12, marginTop: 12 }}>
          The app loads <span className="mono">/data/aadr_v62.parquet</span> and the DuckDB-WASM bundle
          (jsDelivr). Check your network connection.
        </div>
      </div>
    </div>
  );
}
