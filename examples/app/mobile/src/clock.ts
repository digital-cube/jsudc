import { getUdcStorage } from "@jsudc/react/headless";

/*
 * A frozen clock for the end-to-end flows, what the web specs do with `cy.clock(NOW, ["Date"])`:
 * the seeded data (metrics, the recorded quakes) ends on SEED_TODAY, and a chart window ("the last
 * 24 hours") is computed from `Date.now()`. `jsudc://clock?now=<ISO instant>` (app/clock.tsx)
 * freezes `Date.now` there, and remembers it in the app's storage, so a restart keeps it;
 * `jsudc://clock` without `now` restores the real clock. Only `Date.now` is replaced: timers run,
 * and `new Date()` stays the device's. A flow starts from a cleared state, which forgets it.
 */

export const FROZEN_NOW_KEY = "udc-example:frozen-now";

const realNow = Date.now.bind(Date);

/** An ISO instant (`2026-10-27T11:00:00Z`) as epoch ms; `null` for anything else. */
export function parseFrozenNow(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
}

/** Freeze `Date.now` at `at`, or give the real clock back (`null`). */
export function applyFrozenNow(at: number | null): void {
  Date.now = at === null ? realNow : () => at;
}

/** The instant `Date.now` is frozen at, `null` on the real clock. */
export function frozenNow(): number | null {
  return parseFrozenNow(getUdcStorage().get(FROZEN_NOW_KEY));
}

/** At start, after the storage is hydrated: the clock a flow froze before a restart. */
export function initClock(): void {
  applyFrozenNow(frozenNow());
}

/** Freeze the clock at `raw` (an ISO instant), or unfreeze it; remembered across restarts. */
export function setFrozenNow(raw: string | null | undefined): number | null {
  const at = parseFrozenNow(raw);
  getUdcStorage().set(FROZEN_NOW_KEY, at === null ? "" : new Date(at).toISOString());
  applyFrozenNow(at);
  return at;
}
