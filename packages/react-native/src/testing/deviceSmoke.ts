// The device smoke test (spec 2026-11-30 §7.2): the web-platform globals headless relies on,
// each exercised the way the library uses it. Ticket 4's example runs it on the emulator from a
// hidden screen and its first Maestro flow asserts every line passes; Node passes it too
// (test/deviceSmoke.test.ts). What fails on a device gets a fallback in headless.
import type { FilterNode } from "@jsudc/core";
import {
  ageText,
  allZones,
  decodeFilterParam,
  encodeFilterParam,
  formatDateRange,
  ttlText,
} from "@jsudc/react/headless";

// The globals under test, typed here: the package compiles without the DOM library, and React
// Native's types do not declare them (Expo installs them at runtime).
declare const TextEncoder: new () => { encode(input: string): Uint8Array };
declare const TextDecoder: new (
  label?: string,
  options?: { fatal?: boolean },
) => { decode(input: Uint8Array): string };
declare function btoa(data: string): string;
declare function atob(data: string): string;

/**
 * One check: its name, whether it passed, and what was seen when it did not, or how it passed
 * (`detail` on a pass: headless' fallback answered, the runtime has no such method).
 */
export interface SmokeCheck {
  name: string;
  ok: boolean;
  detail?: string;
}

/** A pass with a note on how. */
const passed = (note: string) => ({ note });

function check(name: string, run: () => true | string | { note: string }): SmokeCheck {
  try {
    const r = run();
    if (typeof r === "object") return { name, ok: true, detail: r.note };
    return r === true ? { name, ok: true } : { name, ok: false, detail: r };
  } catch (error) {
    return {
      name,
      ok: false,
      detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
    };
  }
}

const eq = (got: unknown, want: unknown) =>
  JSON.stringify(got) === JSON.stringify(want)
    ? true
    : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`;

/** A filter tree with what the codec must survive: a group, negation, a list, non-ASCII. */
const SAMPLE_FILTER: FilterNode = {
  and: [
    { field: "city", op: "eq", value: "Čačak & Niš", case_insensitive: true },
    {
      not: {
        or: [
          { field: "tags", op: "in", value: ["a b", "ž/š?=#"] },
          { field: "revenue", op: "gte", value: 1250.5 },
        ],
      },
    },
  ],
};

/**
 * Runs every check and returns one line per check, in a fixed order. Never throws.
 */
export function runDeviceSmokeTest(): SmokeCheck[] {
  const instant = new Date(Date.UTC(2026, 10, 30, 12, 34, 0));
  return [
    check("URLSearchParams mutation", () => {
      const p = new URLSearchParams("a=1&tab=table");
      p.append("a", "3");
      p.set("q", "a b č");
      p.delete("tab");
      p.set("a", "2");
      if (!p.has("q") || p.get("a") !== "2" || p.getAll("a").length !== 1)
        return `read back ${p.toString()}`;
      p.sort();
      return eq(p.toString(), "a=2&q=a+b+%C4%8D");
    }),
    check("TextEncoder / TextDecoder (fatal)", () => {
      const bytes = new TextEncoder().encode("čž€");
      const back = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (back !== "čž€") return `round trip gave ${back}`;
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array([0xc4, 0xff]));
      } catch {
        return eq([...bytes], [196, 141, 197, 190, 226, 130, 172]);
      }
      return "invalid UTF-8 decoded without an error";
    }),
    check("btoa / atob", () => {
      const b = btoa("udc:ÿ");
      return b === "dWRjOv8=" && atob(b) === "udc:ÿ" ? true : `btoa gave ${b}`;
    }),
    check("filter codec round trip", () => {
      const raw = encodeFilterParam(SAMPLE_FILTER);
      if (!raw) return "encoded to nothing";
      return eq(decodeFilterParam(raw), SAMPLE_FILTER);
    }),
    check("Intl.DateTimeFormat timeZone", () => {
      const f = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Tokyo",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      });
      return eq(f.format(instant), "21:34");
    }),
    check("Intl.DateTimeFormat formatToParts", () => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(instant);
      const get = (t: string) => parts.find((p) => p.type === t)?.value;
      return eq([get("year"), get("month"), get("day")], ["2026", "11", "30"]);
    }),
    // Hermes has no formatRange (found on the Android emulator, React Native 4/19): headless'
    // `formatDateRange` falls back to the parts there. The check is what the library draws.
    check("date range (formatRange or headless' fallback)", () => {
      const f = new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const end = new Date(instant.getTime() + 3 * 86_400_000);
      const s = formatDateRange(f, instant, end).replace(/\s+/g, " ");
      if (s !== "Nov 30 – Dec 3, 2026") return `got ${s}`;
      const native = typeof (f as { formatRange?: unknown }).formatRange === "function";
      return native ? true : passed("no Intl formatRange: headless' fallback");
    }),
    check("Intl.DateTimeFormat dateStyle", () => {
      const s = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" }).format(
        instant,
      );
      return eq(s, "30.11.2026");
    }),
    // Hermes has no Intl.supportedValuesOf either: headless' `allZones` has the IANA list.
    check("time zones (supportedValuesOf or headless' list)", () => {
      const zones = allZones();
      if (zones.length <= 100 || !zones.includes("Europe/Belgrade")) return `${zones.length} zones`;
      // Today's names, not ICU's old ones (Asia/Katmandu).
      if (!zones.includes("Asia/Kathmandu") || zones.includes("Asia/Katmandu"))
        return "old zone names (Asia/Katmandu)";
      const native =
        typeof (Intl as { supportedValuesOf?: unknown }).supportedValuesOf === "function";
      return native
        ? true
        : passed(`no Intl.supportedValuesOf: headless' list, ${zones.length} zones`);
    }),
    // Hermes has no Intl.RelativeTimeFormat (found on the Android emulator, React Native 7/19):
    // headless' `ageText` has the words of the four built-in locales.
    check("relative time (RelativeTimeFormat or headless' words)", () => {
      const at = new Date(instant.getTime() - 125_000).toISOString();
      const r = eq(
        [ageText(at, instant.getTime(), "en-US"), ageText(at, instant.getTime(), "de-DE")],
        ["2 min. ago", "vor 2 Min."],
      );
      if (r !== true) return r;
      const native =
        typeof (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat === "function";
      return native ? true : passed("no Intl.RelativeTimeFormat: headless' words");
    }),
    check("unit numbers (NumberFormat unit or headless' words)", () =>
      eq([ttlText(1000, "en-US"), ttlText(240_000, "it-IT")], ["1 sec", "4 min"]),
    ),
    check("RegExp /\\p{L}/u", () => {
      const re = /^\p{L}+$/u;
      return re.test("Čačak") && re.test("東京") && !re.test("abc1")
        ? true
        : "no Unicode property escapes";
    }),
  ];
}

/** Did every check pass? */
export function deviceSmokePassed(checks: readonly SmokeCheck[]): boolean {
  return checks.every((c) => c.ok);
}
