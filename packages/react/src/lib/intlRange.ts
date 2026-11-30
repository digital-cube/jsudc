// `Intl.DateTimeFormat#formatRange` where the runtime has it, a fallback where it does not.
// Hermes (React Native's engine) has no `formatRange` (found by the device smoke test of the
// mobile example, React Native 4/19); every browser and Node do, so the web's output is
// unchanged: the fallback only runs where the method is missing.

/** ICU's separator between the two ends of a range: a thin space, an en dash, a thin space. */
export const RANGE_SEPARATOR = " – ";

type Parts = { type: string; value: string }[];

interface RangeFormatter {
  format(date: Date): string;
  formatToParts(date: Date): Parts;
  formatRange?: (start: Date, end: Date) => string;
}

const text = (parts: Parts) => parts.map((p) => p.value).join("");

/**
 * The range from `start` to `end` with `fmt`'s options: the runtime's `formatRange` when it has
 * one; otherwise {@link formatRangeFallback}.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function formatDateRange(fmt: Intl.DateTimeFormat, start: Date, end: Date): string {
  const f = fmt as unknown as RangeFormatter;
  if (typeof f.formatRange === "function") return f.formatRange.call(fmt, start, end);
  return formatRangeFallback(f, start, end);
}

/**
 * A range built from the two dates' parts, the way CLDR's interval patterns read: what the two
 * ends share is written once. The start runs up to its last field that differs, the end starts at
 * its first: `Oct 26 – 30, 2026`, `Oct 30 – Nov 3, 2026`, `Dec 28, 2026 – Jan 3, 2027`; the same
 * day is one date. Close to ICU, not always identical (ICU drops the spaces around a day-only
 * range in some locales: `26.–30. Okt. 2026` here reads `26 – 30. Okt. 2026`).
 *
 * @experimental
 */
export function formatRangeFallback(fmt: RangeFormatter, start: Date, end: Date): string {
  const a = fmt.formatToParts(start);
  const b = fmt.formatToParts(end);
  if (text(a) === text(b)) return text(a);
  const sameShape = a.length === b.length && a.every((p, i) => p.type === b[i]?.type);
  if (!sameShape) return `${text(a)}${RANGE_SEPARATOR}${text(b)}`;
  let first = -1;
  let last = -1;
  a.forEach((p, i) => {
    if (p.type !== "literal" && p.value !== b[i]?.value) {
      if (first === -1) first = i;
      last = i;
    }
  });
  if (first === -1) return `${text(a)}${RANGE_SEPARATOR}${text(b)}`;
  return `${text(a.slice(0, last + 1))}${RANGE_SEPARATOR}${text(b.slice(first))}`;
}
