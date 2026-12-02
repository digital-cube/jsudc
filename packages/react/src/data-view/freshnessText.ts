// The words of a fetched copy's age and TTL, without the badge (React Native 2/19).
//
// Hermes, React Native's engine, has no `Intl.RelativeTimeFormat` and may not format
// `style: "unit"` (found on the Android emulator, React Native 7/19). Where the runtime has them
// (every browser, Node) they answer as before; elsewhere the words below, which are what they say
// in the four built-in locales (en, sr, de, it; any other reads as English).

type Unit = "second" | "minute" | "hour";

/** `Intl.RelativeTimeFormat`'s short past forms, `{n}` the formatted number. */
const AGO: Record<string, Record<Unit, string>> = {
  en: { second: "{n} sec. ago", minute: "{n} min. ago", hour: "{n} hr. ago" },
  sr: { second: "pre {n} sek.", minute: "pre {n} min.", hour: "pre {n} č." },
  de: { second: "vor {n} Sek.", minute: "vor {n} Min.", hour: "vor {n} Std." },
  it: { second: "{n} sec. fa", minute: "{n} min fa", hour: "{n} h fa" },
};

/** `Intl.NumberFormat`'s short units. */
const UNITS: Record<string, Record<Unit, string>> = {
  en: { second: "{n} sec", minute: "{n} min", hour: "{n} hr" },
  sr: { second: "{n} sek", minute: "{n} min", hour: "{n} č" },
  de: { second: "{n} Sek.", minute: "{n} Min.", hour: "{n} Std." },
  it: { second: "{n} s", minute: "{n} min", hour: "{n} h" },
};

const lang = (intlLocale: string) => intlLocale.split(/[-_]/)[0]?.toLowerCase() ?? "en";

function words(table: Record<string, Record<Unit, string>>, intlLocale: string, unit: Unit) {
  return (table[lang(intlLocale)] ?? table.en)?.[unit] as string;
}

const number = (n: number, intlLocale: string) => new Intl.NumberFormat(intlLocale).format(n);

/** `rtf.format(-n, unit)`, or the fallback's words where the runtime has no RelativeTimeFormat. */
function ago(n: number, unit: Unit, intlLocale: string): string {
  const Rtf = (Intl as { RelativeTimeFormat?: typeof Intl.RelativeTimeFormat }).RelativeTimeFormat;
  if (typeof Rtf === "function") {
    return new Rtf(intlLocale, { numeric: "always", style: "short" }).format(-n, unit);
  }
  return words(AGO, intlLocale, unit).replace("{n}", number(n, intlLocale));
}

/** "12 s ago", "3 min ago", "pre 12 s": the age of a fetched copy. */
export function ageText(fetchedAt: string, now: number, intlLocale: string): string {
  const s = Math.max(0, Math.round((now - Date.parse(fetchedAt)) / 1000));
  if (s < 60) return ago(s, "second", intlLocale);
  if (s < 3600) return ago(Math.floor(s / 60), "minute", intlLocale);
  return ago(Math.floor(s / 3600), "hour", intlLocale);
}

/** A cache TTL as people read it: "15 s", "4 min", "2 h". */
export function ttlText(ms: number, intlLocale: string): string {
  const s = Math.round(ms / 1000);
  const [n, unit]: [number, Unit] =
    s < 60
      ? [s, "second"]
      : s < 3600
        ? [Math.round(s / 6) / 10, "minute"]
        : [Math.round(s / 360) / 10, "hour"];
  try {
    if (unitStyleWorks()) return unitFormat(intlLocale, unit).format(n);
  } catch {
    // A runtime that refuses it: the fallback below.
  }
  return words(UNITS, intlLocale, unit).replace("{n}", number(n, intlLocale));
}

const unitFormat = (intlLocale: string, unit: Unit) =>
  new Intl.NumberFormat(intlLocale, { style: "unit", unit, unitDisplay: "short" });

/**
 * Does the runtime's `style: "unit"` say what ICU says? A runtime may refuse it (throws), ignore
 * it (the bare number), or answer otherwise: Hermes on iOS hands it to Foundation's measurement
 * formatter, which rescales to seconds and goes narrow ("1s", 4 minutes as "240 s"; found on the
 * simulator, iOS 26.4). Asked on every call: the mocks of the tests swap `Intl.NumberFormat`.
 */
function unitStyleWorks(): boolean {
  try {
    return (
      unitFormat("en-US", "second").format(1) === "1 sec" &&
      unitFormat("en-US", "minute").format(4) === "4 min"
    );
  } catch {
    return false;
  }
}
