import {
  createContext,
  createElement,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { storage } from "../lib/storage.js";
import { browserZone, currentZone, isValidZone } from "./zoned.js";

/** The zone this browser shows instants in: a preference, not URL state. */
export const TZ_STORAGE_KEY = "udc-tz";
/** Stored when the user picks "Browser": follow the browser's zone wherever it is. */
export const BROWSER_TZ = "browser";

/** The zones the picker lists first. */
export const COMMON_ZONES = [
  "UTC",
  "Europe/Belgrade",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;

export interface TimezoneState {
  /** The IANA zone every instant on screen is drawn in. */
  timeZone: string;
  browserZone: string;
  /** The user follows the browser's zone (nothing else picked). Always `false` when controlled. */
  followsBrowser: boolean;
  /**
   * A zone name, or `BROWSER_TZ`; stored under `udc-tz`. Does nothing when the provider is
   * controlled (`TimezoneProvider zone`): the host owns the zone, and changes its `zone` prop.
   */
  setTimeZone: (zone: string) => void;
  /** The header picker, opened from elsewhere too (the calendar's zone label). */
  pickerOpen: boolean;
  /**
   * Opens or closes jsudc's picker. Does nothing when the provider is controlled
   * (`TimezoneProvider zone`): the host owns the picker too (`onPick`), and `pickerOpen` stays
   * `false`.
   */
  setPickerOpen: (open: boolean) => void;
  /** The host owns the zone (`TimezoneProvider zone`): nothing is read from or written to `udc-tz`. */
  controlled: boolean;
  /**
   * The host's zone picker (`TimezoneProvider onPick`), or `null`. A zone label (the calendar
   * header's chip) calls it when there is one, opens jsudc's picker when the provider keeps the
   * zone itself, and is plain text, not a button, when it is controlled without one.
   */
  onPick: (() => void) | null;
}

/** `BROWSER_TZ`, or a valid zone under today's name (a stored `Europe/Kiev` is `Europe/Kyiv`). */
function known(zone: string): string {
  if (zone === BROWSER_TZ || !isValidZone(zone)) return BROWSER_TZ;
  return currentZone(zone);
}

function stored(): string {
  const v = storage.get(TZ_STORAGE_KEY);
  return v ? known(v) : BROWSER_TZ;
}

const fallback: TimezoneState = {
  timeZone: browserZone(),
  browserZone: browserZone(),
  followsBrowser: true,
  setTimeZone: () => {},
  pickerOpen: false,
  setPickerOpen: () => {},
  controlled: false,
  onPick: null,
};

const TimezoneContext = createContext<TimezoneState | null>(null);

export interface TimezoneProviderProps {
  children: ReactNode;
  /**
   * The zone to show, owned by the host (a preference of the user's account): with it the
   * provider is controlled — `useTimezone().timeZone` is this zone (an old IANA name under
   * today's, an invalid one the browser's), `followsBrowser` is `false`, nothing is read from or
   * written to `udc-tz`, and `setTimeZone` / `setPickerOpen` do nothing. A new value re-renders
   * every instant on screen in it, without a remount. Leave it out and the provider keeps the
   * user's pick itself, stored under `udc-tz`.
   */
  zone?: string;
  /**
   * The host's zone picker: the calendar header's zone label calls it instead of opening
   * jsudc's. Without it a controlled provider's label is plain text.
   */
  onPick?: () => void;
}

/** `zone`, valid and under today's name; the browser's when it is not a zone. */
function hostZone(zone: string, browser: string): string {
  return isValidZone(zone) ? currentZone(zone) : browser;
}

export function TimezoneProvider({ children, zone, onPick }: TimezoneProviderProps) {
  const controlled = zone !== undefined;
  // Controlled: `udc-tz` is not even read.
  const [choice, setChoice] = useState(() => (controlled ? BROWSER_TZ : stored()));
  const [ownPickerOpen, setOwnPickerOpen] = useState(false);
  const browser = useMemo(browserZone, []);

  const setTimeZone = useCallback(
    (next: string) => {
      if (controlled) return;
      const value = known(next);
      storage.set(TZ_STORAGE_KEY, value);
      setChoice(value);
    },
    [controlled],
  );
  const setPickerOpen = useCallback(
    (open: boolean) => {
      if (!controlled) setOwnPickerOpen(open);
    },
    [controlled],
  );
  const pickerOpen = !controlled && ownPickerOpen;
  // The host's latest `onPick`, so an inline arrow does not rebuild the context every render.
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const hasOnPick = onPick !== undefined;
  const pick = useMemo(() => (hasOnPick ? () => onPickRef.current?.() : null), [hasOnPick]);

  const value = useMemo<TimezoneState>(
    () => ({
      timeZone:
        zone !== undefined ? hostZone(zone, browser) : choice === BROWSER_TZ ? browser : choice,
      browserZone: browser,
      followsBrowser: zone === undefined && choice === BROWSER_TZ,
      setTimeZone,
      pickerOpen,
      setPickerOpen,
      controlled: zone !== undefined,
      onPick: pick,
    }),
    [zone, choice, browser, setTimeZone, pickerOpen, setPickerOpen, pick],
  );
  return createElement(TimezoneContext.Provider, { value }, children);
}

/**
 * The display zone. Without a provider (a component rendered on its own in a
 * test) it is the browser's, so nothing that formats an instant needs one.
 */
export function useTimezone(): TimezoneState {
  return useContext(TimezoneContext) ?? fallback;
}
