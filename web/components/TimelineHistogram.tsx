"use client";

import * as Plot from "@observablehq/plot";
import { useEffect, useRef, useState } from "react";

import { colorForYear, formatYear } from "../lib/colorRamp";
import type { HistogramBin } from "../lib/types";

interface Props {
  bins: HistogramBin[];
  window: [number, number];
  extent: [number, number];
  colorExtent: [number, number];
  binSize?: number;
}

export default function TimelineHistogram({ bins, window, extent, colorExtent, binSize = 250 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [start, end] = window;
  const [minYear, maxYear] = extent;
  const [cMin, cMax] = colorExtent;

  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const chart = Plot.plot({
      width,
      height: 110,
      marginLeft: 44,
      marginBottom: 22,
      marginTop: 6,
      x: {
        domain: [minYear, maxYear],
        label: null,
        tickFormat: (y: number) => formatYear(y),
        ticks: 6,
      },
      y: { label: null, ticks: 3, grid: true },
      style: { background: "transparent", color: "#8b95ac", fontSize: "10px" },
      marks: [
        Plot.rectY(bins, {
          x: "bin",
          y: "n",
          interval: binSize,
          fill: (d: HistogramBin) => `rgb(${colorForYear(d.bin, cMin, cMax).join(",")})`,
          fillOpacity: (d: HistogramBin) => (d.bin >= start && d.bin <= end ? 0.95 : 0.22),
          inset: 0.3,
        }),
        Plot.ruleY([0]),
        Plot.ruleX([start, end], { stroke: "#e3e9f5", strokeWidth: 1, strokeDasharray: "2,2" }),
      ],
    });
    ref.current.replaceChildren(chart);
    return () => chart.remove();
  }, [bins, width, start, end, minYear, maxYear, cMin, cMax, binSize]);

  return <div ref={ref} style={{ width: "100%" }} />;
}
