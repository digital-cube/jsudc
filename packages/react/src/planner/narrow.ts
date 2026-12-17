// The planner's narrow layout (M10): measured on the planner's OWN box, not the window — a
// container query, so a planner embedded in a narrow panel is narrow as on a phone. Measured in
// script rather than with CSS `@container` because the threshold is the host's (`narrowBelow`; a
// container query's condition cannot read a variable) and a host's `renderRowHead` hears it
// (`ctx.narrow`). The CSS keys on the root's `data-narrow`.
import { type RefObject, useLayoutEffect, useState } from "react";

/**
 * Narrow while `ref`'s element is laid out (wider than 0) and narrower than `below` px. `below`
 * 0 (or less): never. Measured before the first paint, then on every resize.
 */
export function usePlannerNarrow(ref: RefObject<HTMLElement | null>, below: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || below <= 0) {
      setNarrow(false);
      return;
    }
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setNarrow(w > 0 && w < below);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, below]);
  return narrow;
}
