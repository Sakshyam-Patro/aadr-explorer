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
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Header onOpenConsole={() => setConsoleOpen(true)} />

      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <aside
          className="panel"
          style={{
            width: 312,
            margin: 12,
            marginRight: 0,
            padding: 18,
            overflowY: "auto",
            borderRadius: 14,
            flexShrink: 0,
          }}
        >
          {facets ? (
            <FilterPanel facets={facets} filters={filters} onChange={setFilters} counts={counts} />
          ) : (
            <div className="dim">Loading facets…</div>
          )}
          <CaveatBox />
        </aside>

        <main style={{ flex: 1, position: "relative", margin: 12, borderRadius: 14, overflow: "hidden" }}>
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

              <div
                className="panel"
                style={{
                  position: "absolute",
                  left: 16,
                  right: 16,
                  bottom: 16,
                  padding: "10px 16px 14px",
                  zIndex: 10,
                }}
              >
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
        <div
          className="panel"
          style={{
            position: "fixed",
            left: 12,
            right: 12,
            bottom: 12,
            height: "46vh",
            padding: 18,
            zIndex: 50,
            borderRadius: 14,
            boxShadow: "0 -10px 40px rgba(0,0,0,0.5)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 15 }}>SQL console · DuckDB-WASM</h2>
            <button
              onClick={() => setConsoleOpen(false)}
              style={{ background: "transparent", border: "1px solid var(--border)", borderRadius: 8, color: "var(--text-dim)", padding: "4px 10px" }}
            >
              Close
            </button>
          </div>
          <div style={{ height: "calc(46vh - 70px)" }}>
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

function Header({ onOpenConsole }: { onOpenConsole: () => void }) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 22px",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
        <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
          AADR&nbsp;<span style={{ color: "var(--accent)" }}>Explorer</span>
        </span>
        <span className="dim" style={{ fontSize: 12.5 }}>
          ancient DNA across space &amp; time · v62.0
        </span>
      </div>
      <nav style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button
          onClick={onOpenConsole}
          style={{
            padding: "7px 14px",
            borderRadius: 8,
            border: "1px solid var(--border-strong)",
            background: "rgba(34,211,238,0.08)",
            color: "var(--accent)",
            fontSize: 13,
          }}
        >
          SQL console
        </button>
        <Link
          href="/pipeline"
          style={{
            padding: "7px 14px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            color: "var(--text)",
            fontSize: 13,
          }}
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
      style={{
        marginTop: 20,
        paddingTop: 16,
        borderTop: "1px solid var(--border)",
        fontSize: 11.5,
        lineHeight: 1.55,
        color: "var(--text-faint)",
      }}
    >
      <b style={{ color: "var(--text-dim)" }}>Caveats.</b> Culture &amp; period are a best-effort
      interpretation parsed from <span className="mono">Group ID</span>, not authoritative taxonomy.
      The AADR contains genotypes + metadata only — <b>no</b> admixture, PCA, or ancestry components.
      Coverage/QC reflect the AADR <span className="mono">ASSESSMENT</span> field.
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
