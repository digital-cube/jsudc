import {
  createContext,
  createElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** Epoch milliseconds of the host's "now". */
export type UdcNow = () => number;

/**
 * How far the host's clock may move away from the machine's between two `now` functions before
 * it counts as moved (a developer clock panel, a test stepping its fixed clock). A function
 * that only follows the machine's clock (`() => Date.now() + offset`, written inline, so new
 * every render) does not move it: nothing below reads the clock again for it.
 */
const MOVED_MS = 50;

interface ClockState {
  now: UdcNow;
  /** `now() - Date.now()` when `now` was last read. */
  offset: number;
  /** Counts the moves: the read function below changes with it. */
  moves: number;
}

// `Date.now` looked up on every call: a test that fakes the machine's clock is followed.
const machine: UdcNow = () => Date.now();

const ClockContext = createContext<UdcNow>(machine);

/**
 * The host's clock for everything below that shows "now": the calendar's today and its now line,
 * the age of a fetched copy, a chart's window, a kanban card's overdue, a picker's empty
 * value, a new tree reply's timestamp. Without it the machine's clock (`Date.now()`).
 *
 * `now` may be a new function every render. When the clock it reads has moved (its distance
 * from the machine's clock changed), the views below read it again at once, without a remount;
 * otherwise they read it on their own tick (the calendar once a minute). A host whose `now`
 * stays the same function while its clock jumps is seen on that tick.
 */
export function UdcClockProvider({ now, children }: { now: UdcNow; children?: ReactNode }) {
  const latest = useRef(now);
  latest.current = now;
  const [state, setState] = useState<ClockState>(() => ({
    now,
    offset: now() - Date.now(),
    moves: 0,
  }));
  let { moves } = state;
  if (state.now !== now) {
    const offset = now() - Date.now();
    if (Math.abs(offset - state.offset) > MOVED_MS) moves += 1;
    // Derived state: React renders this component again at once, before its children.
    setState({ now, offset, moves });
  }
  // One function per move, so effects that depend on it read the clock again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `moves` is the dependency on purpose
  const read = useMemo<UdcNow>(() => () => latest.current(), [moves]);
  return createElement(ClockContext.Provider, { value: read }, children);
}

/**
 * The clock in effect: the nearest `UdcClockProvider`'s, else `Date.now`. A new function when
 * the host's clock moved, so `useEffect(…, [clock])` reads it again; call it in an event
 * handler, or during render for a value that need not tick.
 */
export function useUdcClock(): UdcNow {
  return useContext(ClockContext);
}

/**
 * "Now" in epoch milliseconds, read again every `everyMs` (none for `0`) and at once when the
 * host's clock moves. The calendar's now line ticks once a minute (the default).
 */
export function useUdcNow(everyMs = 60_000): number {
  const clock = useUdcClock();
  const [state, setState] = useState(() => ({ clock, now: clock() }));
  let current = state;
  if (state.clock !== clock) {
    current = { clock, now: clock() };
    setState(current);
  }
  useEffect(() => {
    if (!everyMs || everyMs <= 0) return;
    const id = setInterval(() => setState({ clock, now: clock() }), everyMs);
    return () => clearInterval(id);
  }, [clock, everyMs]);
  return current.now;
}
