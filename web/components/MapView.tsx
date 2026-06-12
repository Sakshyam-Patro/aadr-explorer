"use client";

import { DataFilterExtension } from "@deck.gl/extensions";
import { ScatterplotLayer } from "@deck.gl/layers";
import { DeckGL } from "@deck.gl/react";
import { useMemo } from "react";
import { Map } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";

import { colorForYear } from "../lib/colorRamp";
import type { SampleRow } from "../lib/types";

// Free, token-free dark vector basemap (CARTO dark-matter).
const MAP_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const INITIAL_VIEW_STATE = {
  longitude: 28,
  latitude: 32,
  zoom: 1.6,
  pitch: 0,
  bearing: 0,
};

interface MapViewProps {
  points: SampleRow[];
  yearWindow: [number, number];
  colorExtent: [number, number];
  displayMin: number;
  onSelect: (row: SampleRow | null) => void;
}

export default function MapView({
  points,
  yearWindow,
  colorExtent,
  displayMin,
  onSelect,
}: MapViewProps) {
  const [start, end] = yearWindow;
  // When the start handle sits at the display floor, include older (archaic) outliers too.
  const effStart = start <= displayMin ? -1e9 : start;
  const filterRange: [number, number] = [effStart, end];
  const [minYear, maxYear] = colorExtent;

  const layers = useMemo(() => {
    const filterExt = new DataFilterExtension({ filterSize: 1 });
    const common = {
      data: points,
      getPosition: (d: SampleRow) => [d.lon, d.lat] as [number, number],
      getFilterValue: (d: SampleRow) => d.year_ce,
      filterRange,
      extensions: [filterExt],
      updateTriggers: { getFillColor: [minYear, maxYear] },
    };
    return [
      // soft glow halo
      new ScatterplotLayer({
        ...common,
        id: "halo",
        radiusUnits: "pixels",
        getRadius: 7,
        radiusMinPixels: 4,
        radiusMaxPixels: 16,
        getFillColor: (d: SampleRow) => {
          const [r, g, b] = colorForYear(d.year_ce, minYear, maxYear);
          return [r, g, b, 38];
        },
        pickable: false,
      }),
      // crisp core point
      new ScatterplotLayer({
        ...common,
        id: "samples",
        radiusUnits: "pixels",
        getRadius: 2.6,
        radiusMinPixels: 1.8,
        radiusMaxPixels: 6,
        stroked: true,
        lineWidthUnits: "pixels",
        getLineWidth: (d: SampleRow) => (d.is_outlier ? 1 : 0),
        getLineColor: [251, 113, 133, 200],
        getFillColor: (d: SampleRow) => {
          const [r, g, b] = colorForYear(d.year_ce, minYear, maxYear);
          return [r, g, b, 235];
        },
        pickable: true,
        onClick: (info) => {
          onSelect((info.object as SampleRow) ?? null);
          return true;
        },
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, start, end, effStart, minYear, maxYear]);

  return (
    <DeckGL
      initialViewState={INITIAL_VIEW_STATE}
      controller={{ dragRotate: false }}
      layers={layers}
      getTooltip={({ object }) =>
        object
          ? {
              html: `<div style="font:12px var(--mono);max-width:240px">
                <b>${(object as SampleRow).genetic_id}</b><br/>
                ${(object as SampleRow).population_label ?? (object as SampleRow).group_id}</div>`,
              style: {
                background: "rgba(8,10,18,0.92)",
                color: "#e3e9f5",
                border: "1px solid rgba(125,145,185,0.32)",
                borderRadius: "8px",
                padding: "8px 10px",
              },
            }
          : null
      }
    >
      <Map mapStyle={MAP_STYLE} reuseMaps />
    </DeckGL>
  );
}
