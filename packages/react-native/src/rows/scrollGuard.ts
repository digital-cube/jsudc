// A swipe is not a tap on a row (React Native 9/19). With every row pressable (tap rule 5) two
// touches would open the record sheet though the user only scrolled: on Android a touch that halts
// a fling still delivers `onPress` to the row under the finger, and a fast swipe the list does not
// take over in time ends as a press. So a row's press counts as a tap only when the finger came up
// within `TAP_SLOP` of where it went down (the press event is the release: `onPress` fires before
// a quick touch's `onPressOut`), and not within `SCROLL_TAP_GUARD_MS` of the list's last scroll
// event.
import { useCallback, useMemo, useRef } from "react";
import type { GestureResponderEvent } from "react-native";

/** How long after the last scroll event a press is taken as the end of the scroll, ms. */
export const SCROLL_TAP_GUARD_MS = 250;
/** How far a finger may move between press and release and still tap, dp. */
export const TAP_SLOP = 10;

/** @experimental may change until `@jsudc/react-native` ships. */
export interface ScrollTapGuard {
  /** Call from the list's `onScroll` (and a sideways scroll's). */
  onScroll: () => void;
  /** A row's `onPressIn`: where the finger went down. */
  pressIn: (e: GestureResponderEvent) => void;
  /** Whether a row's `onPress` event is a tap (not a swipe, not the end of a scroll). */
  isTap: (e: GestureResponderEvent) => boolean;
}

const at = (e: GestureResponderEvent) => ({ x: e.nativeEvent?.pageX, y: e.nativeEvent?.pageY });

/**
 * Tell a row's taps from swipes.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useScrollTapGuard(): ScrollTapGuard {
  const last = useRef(Number.NEGATIVE_INFINITY);
  const down = useRef<{ x: number; y: number } | null>(null);
  const onScroll = useCallback(() => {
    last.current = Date.now();
  }, []);
  const pressIn = useCallback((e: GestureResponderEvent) => {
    const p = at(e);
    down.current = typeof p.x === "number" && typeof p.y === "number" ? { x: p.x, y: p.y } : null;
  }, []);
  const isTap = useCallback((e: GestureResponderEvent) => {
    if (Date.now() - last.current < SCROLL_TAP_GUARD_MS) return false;
    const from = down.current;
    const to = at(e);
    if (!from || typeof to.x !== "number" || typeof to.y !== "number") return true;
    return Math.hypot(to.x - from.x, to.y - from.y) <= TAP_SLOP;
  }, []);
  return useMemo(() => ({ onScroll, pressIn, isTap }), [onScroll, pressIn, isTap]);
}
