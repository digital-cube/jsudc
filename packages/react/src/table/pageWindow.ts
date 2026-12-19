// The pager's arithmetic, without its buttons (React Native 2/19).

/**
 * N5 (0.22.0): how many page numbers the pager shows. `all`: every page while there are at most
 * this many (default 0, never). `radius`: the pages on either side of the current one otherwise
 * (default 1).
 */
export interface PageWindowOptions {
  all?: number;
  radius?: number;
}

/**
 * Page numbers to show: first, last, and a window around the current one; `null` is a gap.
 * `shape` is the window's radius (the old call) or `{ all, radius }`: with `all`, every page
 * while `pages <= all`.
 */
export function pageWindow(
  page: number,
  pages: number,
  shape: number | PageWindowOptions = 1,
): (number | null)[] {
  const { all = 0, radius = 1 } = typeof shape === "number" ? { radius: shape } : shape;
  const out: (number | null)[] = [];
  for (let p = 1; p <= pages; p++) {
    const keep = pages <= all || p === 1 || p === pages || Math.abs(p - page) <= radius;
    // A gap of exactly one page shows that page rather than an ellipsis.
    const bridge =
      (p === 2 && page - radius === 3) || (p === pages - 1 && page + radius === pages - 2);
    if (keep || bridge) out.push(p);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}
