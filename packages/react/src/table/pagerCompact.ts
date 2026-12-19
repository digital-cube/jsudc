// N1 (0.22.0): the pager's compact layout, measured on the pager's OWN box (the `nav`), not the
// window — a container query, so a list in a narrow pane is compact as on a phone. Measured in
// script rather than with CSS `@container` because the threshold is the host's
// (`chrome.pager.compactBelow`; a container query's condition cannot read a variable) and because
// CSS alone cannot change which page numbers are drawn. One flag drives all of it: the wrap,
// icon-only Previous / Next, no First / Last and status, and the narrow window. The nav carries
// it as `data-compact`.
import { type RefObject, useLayoutEffect, useState } from "react";

/** The root font size in px (what `rem` means here); 16 where it cannot be read. */
function rootFontSize(): number {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return 16;
  const px = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(px) && px > 0 ? px : 16;
}

/**
 * `compactBelow` in px: a number is px, a string `"<n>px"`, `"<n>rem"` or a bare `"<n>"` (px).
 * `false`, `0`, a negative or an unreadable value: 0 (never compact).
 */
export function pagerCompactPx(below: string | number | false | undefined): number {
  if (below === false || below === undefined) return 0;
  if (typeof below === "number") return Number.isFinite(below) && below > 0 ? below : 0;
  const m = /^\s*(\d*\.?\d+)\s*(px|rem)?\s*$/i.exec(below);
  if (!m) return 0;
  const n = Number.parseFloat(m[1] as string);
  return m[2]?.toLowerCase() === "rem" ? n * rootFontSize() : n;
}

/**
 * Compact while `ref`'s element is laid out (wider than 0) and narrower than `below`. Measured
 * before the first paint, then on every resize. The nav's width is its container's (it is a
 * block in the frame's column), so what the flag changes inside it never feeds back.
 */
export function usePagerCompact(
  ref: RefObject<HTMLElement | null>,
  below: string | number | false,
): boolean {
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const px = pagerCompactPx(below);
    if (!el || px <= 0) {
      setCompact(false);
      return;
    }
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setCompact(w > 0 && w < px);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, below]);
  return compact;
}
