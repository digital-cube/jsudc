// The words of a fetched copy's age and TTL, without the badge (React Native 2/19).

/** "12 s ago", "3 min ago", "pre 12 s": the age of a fetched copy. @experimental */
export function ageText(fetchedAt: string, now: number, intlLocale: string): string {
  const s = Math.max(0, Math.round((now - Date.parse(fetchedAt)) / 1000));
  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: "always", style: "short" });
  if (s < 60) return rtf.format(-s, "second");
  if (s < 3600) return rtf.format(-Math.floor(s / 60), "minute");
  return rtf.format(-Math.floor(s / 3600), "hour");
}

/** A cache TTL as people read it: "15 s", "4 min", "2 h". @experimental */
export function ttlText(ms: number, intlLocale: string): string {
  const s = Math.round(ms / 1000);
  const [n, unit] =
    s < 60
      ? [s, "second"]
      : s < 3600
        ? [Math.round(s / 6) / 10, "minute"]
        : [Math.round(s / 360) / 10, "hour"];
  return new Intl.NumberFormat(intlLocale, { style: "unit", unit, unitDisplay: "short" }).format(n);
}
