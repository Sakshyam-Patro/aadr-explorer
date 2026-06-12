// Time gradient for the "dark observatory" theme:
// oldest (deep past) -> violet/indigo, mid -> teal/cyan, recent -> amber/gold.

type RGB = [number, number, number];

// Stratigraphic ramp: deep indigo out of the deep past, up through verdigris and
// ochre into warm bone at the present — climbing out of the strata toward the light.
const STOPS: [number, RGB][] = [
  [0.0, [74, 58, 112]], // deep indigo (oldest)
  [0.3, [44, 92, 116]], // petrol blue
  [0.55, [62, 162, 142]], // verdigris
  [0.8, [216, 156, 78]], // ochre
  [1.0, [240, 228, 206]], // bone (most recent)
];

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/** Map a CE year to an RGB color across the supplied data extent. */
export function colorForYear(year: number, minYear: number, maxYear: number): RGB {
  const t = clamp((year - minYear) / (maxYear - minYear || 1), 0, 1);
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [t0, c0] = STOPS[i];
    const [t1, c1] = STOPS[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0 || 1);
      return [lerp(c0[0], c1[0], f), lerp(c0[1], c1[1], f), lerp(c0[2], c1[2], f)];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** CSS gradient mirroring the ramp, for the legend. */
export const RAMP_CSS = `linear-gradient(90deg, ${STOPS.map(
  ([t, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`,
).join(", ")})`;

/** Human label for a CE year (negative = BCE). */
export function formatYear(year: number): string {
  if (year < 0) return `${Math.abs(year).toLocaleString()} BCE`;
  if (year === 0) return "1 BCE/CE";
  return `${year.toLocaleString()} CE`;
}
