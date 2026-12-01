// The chart window's parts outside a component (React Native 15/19, spec 2026-11-30 §5.1): the
// window is headless' (`readWindow`, `writeWindow`, `windowRange`, `windowCondition`,
// `useChartWindow`), kept in the `win` / `from` / `to` parameters as on the web. A browser keeps
// those in the URL across a reload; a phone's screen opens without them after a restart. So the
// window a user picked is also remembered per collection (as the paging mode is), and a screen
// that opens without one reads it from there: once set, it applies on every tab of the view (as a
// window in the URL does on the web) until it is dropped.
import {
  type ChartWindowState,
  FROM_PARAM,
  getUdcStorage,
  TO_PARAM,
  type UrlStateAdapter,
  WIN_PARAM,
  zonedParts,
} from "@jsudc/react/headless";

export const WINDOW_PARAMS = [WIN_PARAM, FROM_PARAM, TO_PARAM] as const;

/** Where the window of `collection` is remembered. @experimental */
export function windowStorageKey(collection: string): string {
  return `udc-chart-window:${collection}`;
}

function readStored(key: string): string {
  try {
    return getUdcStorage().get(key) ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string): void {
  try {
    getUdcStorage().set(key, value);
  } catch {
    // Not remembered; the screen's own state still holds it.
  }
}

/** The window parameters of `params` alone, as a query string (`win=7d`), `""` without one. */
export function windowParams(params: URLSearchParams): string {
  const out = new URLSearchParams();
  for (const k of WINDOW_PARAMS) {
    const v = params.get(k);
    if (v) out.set(k, v);
  }
  return out.toString();
}

/**
 * `inner` that remembers the window under `key`: a state without `win`, `from` and `to` reads the
 * remembered one; a write that carries a window remembers it, and one that drops it (the clear
 * button) forgets it.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function rememberWindow(inner: UrlStateAdapter, key: string): UrlStateAdapter {
  const read = (): URLSearchParams => {
    const params = inner.get();
    if (WINDOW_PARAMS.some((k) => params.has(k))) return params;
    const stored = new URLSearchParams(readStored(key));
    for (const k of WINDOW_PARAMS) {
      const v = stored.get(k);
      if (v) params.set(k, v);
    }
    return params;
  };
  return {
    get: read,
    set(next, opts) {
      const had = windowParams(read());
      const now = windowParams(next);
      if (now !== had || (now && readStored(key) !== now)) writeStored(key, now);
      inner.set(next, opts);
    },
    subscribe: (listener) => inner.subscribe(listener),
  };
}

/** A wall time (`2026-10-26T08:00`) as a `Date` whose local fields are those: what a picker shows. */
export function wallToPickerDate(wall: string | null): Date | null {
  const m = wall ? /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(wall) : null;
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** What a picker answered (its local fields) as a wall time to read in the view's zone. */
export function pickerDateToWall(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** An instant as the zone's wall time, as a picker shows it. */
export function instantToPickerDate(t: number, timeZone: string): Date {
  const p = zonedParts(t, timeZone);
  return new Date(p.y, p.m - 1, p.d, p.hh, p.mm);
}

/**
 * The window as a flow reads it off the control (spec §7.8): the condition the lists carry
 * (`ts between <from> and <to>`, in the zone's offset) and the zone.
 */
export function windowSummary(win: ChartWindowState): string {
  const { cfg, cond, timeZone } = win;
  const sel = win.sel.kind === "preset" ? win.sel.preset : "custom";
  const c = cond as { field?: string; op?: string; value?: unknown } | undefined;
  const what = !c?.op
    ? `${cfg.field} open`
    : Array.isArray(c.value)
      ? `${c.field} ${c.op} ${String(c.value[0])} and ${String(c.value[1])}`
      : `${c.field} ${c.op} ${String(c.value)}`;
  return `${sel}; ${what}; ${timeZone}`;
}
