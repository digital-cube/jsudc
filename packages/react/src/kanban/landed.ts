import { useCallback, useEffect, useRef, useState } from "react";

/** K3: how long a card that has just landed carries `data-landed`. */
export const LANDED_MS = 1500;

/**
 * The cards that have just landed: card id → the lane key it landed in (the lanes board), `null`
 * on the plain board.
 */
export type Landed = ReadonlyMap<string, string | null>;

export const NONE_LANDED: Landed = new Map();

/**
 * K3. `land(id, lane)` marks a card as just landed for `LANDED_MS`; landing it again inside that
 * time starts the time again. Each card has its own timer, so a second card landing does not cut
 * the first one short; all of them are cleared on unmount.
 */
export function useLanded(): { landed: Landed; land: (id: string, lane: string | null) => void } {
  const [landed, setLanded] = useState<Landed>(NONE_LANDED);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    const own = timers.current;
    return () => {
      alive.current = false;
      for (const timer of own.values()) clearTimeout(timer);
      own.clear();
    };
  }, []);
  const land = useCallback((id: string, lane: string | null) => {
    // A move that settles after the board went away lands nowhere (and leaves no timer).
    if (!alive.current) return;
    const own = timers.current;
    clearTimeout(own.get(id));
    setLanded((m) => (m.get(id) === lane ? m : new Map(m).set(id, lane)));
    own.set(
      id,
      setTimeout(() => {
        own.delete(id);
        setLanded((m) => {
          if (!m.has(id)) return m;
          const next = new Map(m);
          next.delete(id);
          return next;
        });
      }, LANDED_MS),
    );
  }, []);
  return { landed, land };
}
