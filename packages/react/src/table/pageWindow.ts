// The pager's arithmetic, without its buttons (React Native 2/19, @experimental).

/**
 * Page numbers to show: first, last, and a window around the current one; `null` is a gap.
 * @experimental
 */
export function pageWindow(page: number, pages: number, radius = 1): (number | null)[] {
  const out: (number | null)[] = [];
  for (let p = 1; p <= pages; p++) {
    const keep = p === 1 || p === pages || Math.abs(p - page) <= radius;
    // A gap of exactly one page shows that page rather than an ellipsis.
    const bridge =
      (p === 2 && page - radius === 3) || (p === pages - 1 && page + radius === pages - 2);
    if (keep || bridge) out.push(p);
    else if (out[out.length - 1] !== null) out.push(null);
  }
  return out;
}
