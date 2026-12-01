// A sideways swipe that steps the calendar's window (spec 2026-11-30 §5.4: "swipe or the arrows for
// the next period"): on the toolbar, the day headers, a one-day grid and the month.
import { useMemo, useRef } from "react";
import { type GestureResponderHandlers, PanResponder } from "react-native";
import { swipeStep } from "./model.js";

/** Pan handlers for `onStep`'s surface: to the left is the next period, to the right the previous. */
export function useSwipe(onStep: (dir: 1 | -1) => void): {
  panHandlers: GestureResponderHandlers;
} {
  // The latest callback, without a new responder (mid-gesture) on every render.
  const step = useRef(onStep);
  step.current = onStep;
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          const dir = swipeStep(g.dx, g.dy);
          if (dir !== 0) step.current(dir);
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [],
  );
}
