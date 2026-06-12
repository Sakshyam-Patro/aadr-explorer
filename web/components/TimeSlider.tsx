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
    <div className="panel" style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <button
          onClick={onTogglePlay}
          aria-label={playing ? "Pause" : "Play"}
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            border: "1px solid var(--border-strong)",
            background: playing ? "var(--accent)" : "rgba(255,255,255,0.04)",
            color: playing ? "#06070d" : "var(--text)",
            fontSize: 15,
            flexShrink: 0,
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
            borderRadius: 8,
            padding: "6px 10px",
            fontSize: 12,
          }}
        >
          Reset
        </button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="mono" style={{ fontSize: 13, color: "var(--accent)" }}>
          {formatYear(start)}
        </span>
        <div style={{ flex: 1, margin: "0 14px", height: 6, borderRadius: 4, background: RAMP_CSS, opacity: 0.85 }} />
        <span className="mono" style={{ fontSize: 13, color: "var(--accent-2)" }}>
          {formatYear(end)}
        </span>
      </div>
    </div>
  );
}
