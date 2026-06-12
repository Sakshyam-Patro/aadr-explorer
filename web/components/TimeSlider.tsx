"use client";

import { formatYear, RAMP_CSS } from "../lib/colorRamp";

interface TimeSliderProps {
  extent: [number, number];
  window: [number, number];
  onChange: (w: [number, number]) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
}

export default function TimeSlider({
  extent,
  window,
  onChange,
  playing,
  onTogglePlay,
  onReset,
}: TimeSliderProps) {
  const [min, max] = extent;
  const [start, end] = window;
  const span = max - min || 1;
  const startPct = ((start - min) / span) * 100;
  const endPct = ((end - min) / span) * 100;

  return (
    <div className="panel" style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 11, background: "transparent", border: "none", boxShadow: "none", backdropFilter: "none" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <button
          onClick={onTogglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className={playing ? "playing-pulse" : undefined}
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            border: `1px solid ${playing ? "var(--accent)" : "var(--border-strong)"}`,
            background: playing ? "var(--accent)" : "rgba(236,225,205,0.04)",
            color: playing ? "#0b0907" : "var(--text)",
            fontSize: 13,
            flexShrink: 0,
            transition: "background .2s, border-color .2s",
          }}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <div style={{ flex: 1 }}>
          <div className="time-track">
            <div
              className="time-track-fill"
              style={{ left: `${startPct}%`, right: `${100 - endPct}%` }}
            />
            <input
              type="range"
              className="time-range"
              min={min}
              max={max}
              step={10}
              value={start}
              onChange={(e) => onChange([Math.min(+e.target.value, end - 10), end])}
            />
            <input
              type="range"
              className="time-range"
              min={min}
              max={max}
              step={10}
              value={end}
              onChange={(e) => onChange([start, Math.max(+e.target.value, start + 10)])}
            />
          </div>
        </div>
        <button
          onClick={onReset}
          className="dim"
          style={{
            background: "transparent",
            border: "1px solid var(--border)",
            borderRadius: 2,
            padding: "6px 11px",
            fontSize: 10,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
          }}
        >
          Reset
        </button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="mono" style={{ fontSize: 13, color: "var(--accent)", letterSpacing: "0.02em" }}>
          {formatYear(start)}
        </span>
        <div style={{ flex: 1, margin: "0 16px", height: 3, background: RAMP_CSS, opacity: 0.9 }} />
        <span className="mono" style={{ fontSize: 13, color: "var(--accent-2)", letterSpacing: "0.02em" }}>
          {formatYear(end)}
        </span>
      </div>
    </div>
  );
}
