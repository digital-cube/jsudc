// The arithmetic of the sparkline and the heading glyph, without their SVG (React Native 2/19,
// @experimental).

/** The finite numbers of a value that should be an array (a history); anything else drops out. @experimental */
export function sparkValues(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x) : NaN))
    .filter((x) => Number.isFinite(x));
}

export interface SparkGeometry {
  /** `[x, y]` per value, in px of a `width` × `height` box (y down). */
  points: [number, number][];
  min: number;
  max: number;
}

/**
 * A line framed on its own values: the lowest at the bottom, the highest at
 * the top, inside `pad` px of the box (a flat line sits in the middle).
 * Oldest left, newest right; one value is a single point at the right edge.
 * @experimental
 */
export function sparkGeometry(
  values: readonly number[],
  width: number,
  height: number,
  pad = 2,
): SparkGeometry | null {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const w = width - 2 * pad;
  const h = height - 2 * pad;
  const round = (n: number) => Math.round(n * 100) / 100;
  const points = values.map((v, i): [number, number] => {
    const x = values.length === 1 ? width - pad : pad + (i / (values.length - 1)) * w;
    const y = span === 0 ? height / 2 : pad + (1 - (v - min) / span) * h;
    return [round(x), round(y)];
  });
  return { points, min, max };
}

/** Degrees clockwise from north as `[0, 360)`; `null` for anything that is not a number. @experimental */
export function headingDegrees(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null;
}
