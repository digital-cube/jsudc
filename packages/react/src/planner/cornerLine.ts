// The bottom line of the head (the Week's days, the Day's one line) as a CSS variable on the frame,
// for the names a host puts on it in the corner (`udc-planner-corner-names`, R9). Measured: its
// height is its content's, which `renderDayHead` may draw.
import { useLayoutEffect, useState } from "react";

export const CORNER_LINE_VAR = "--udc-planner-corner-line";

/** Keep the line's height on the frame while `on` (the corner is the host's). */
export function usePlannerCornerLine(on: boolean, frame: () => HTMLElement | null) {
  // Another one with another preset, or another frame.
  const [line, setLine] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const lines = on ? frame()?.querySelectorAll<HTMLElement>(".udc-scroll-frame-head-line") : null;
    setLine(lines?.[lines.length - 1] ?? null);
  });
  useLayoutEffect(() => {
    const el = line?.closest<HTMLElement>(".udc-scroll-frame");
    if (!line || !el) return;
    const write = () => {
      const px = line.getBoundingClientRect().height;
      // Not laid out (a hidden tab): what it was.
      if (px > 0) el.style.setProperty(CORNER_LINE_VAR, `${px}px`);
    };
    write();
    // A frame later: the corner may grow the head, and a write inside the observer's callback
    // would resize what the frame's controller observes in the same frame.
    let next: number | null = null;
    const watch =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            next ??= requestAnimationFrame(() => {
              next = null;
              write();
            });
          })
        : null;
    watch?.observe(line);
    return () => {
      watch?.disconnect();
      if (next !== null) cancelAnimationFrame(next);
      el.style.removeProperty(CORNER_LINE_VAR);
    };
  }, [line]);
}
