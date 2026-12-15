// J3: `search.debounce_ms`, how long the search box waits after the last keystroke.
import { describe, expect, it } from "vitest";
import {
  resolveSearchDebounceMs,
  SEARCH_DEBOUNCE_DEFAULT_MS,
  SearchConfigSchema,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.search.debounce_ms", () => {
  it("stays absent from a search block that does not set it: 300 ms, as before", () => {
    const v = ViewConfigSchema.parse({ search: { fields: ["name"] } });
    expect(v.search?.debounce_ms).toBeUndefined();
    expect("debounce_ms" in (v.search ?? {})).toBe(false);
    expect(SEARCH_DEBOUNCE_DEFAULT_MS).toBe(300);
    expect(resolveSearchDebounceMs(undefined, v.search)).toBe(300);
    expect(resolveSearchDebounceMs(undefined, undefined)).toBe(300);
  });

  it("takes a whole number of ms, 0 included", () => {
    for (const ms of [0, 1, 150, 1000]) {
      const s = SearchConfigSchema.parse({ fields: ["name"], debounce_ms: ms });
      expect(s.debounce_ms).toBe(ms);
      expect(resolveSearchDebounceMs(undefined, s)).toBe(ms);
    }
  });

  it("refuses a negative, fractional or non-number value", () => {
    const ok = (debounce_ms: unknown) =>
      SearchConfigSchema.safeParse({ fields: ["name"], debounce_ms }).success;
    expect(ok(-1)).toBe(false);
    expect(ok(1.5)).toBe(false);
    expect(ok("300")).toBe(false);
    expect(ok(null)).toBe(false);
    expect(ok(Number.NaN)).toBe(false);
  });

  it("lets the host's value win, and ignores a host value that is not a whole number ≥ 0", () => {
    const s = { debounce_ms: 500 };
    expect(resolveSearchDebounceMs(0, s)).toBe(0);
    expect(resolveSearchDebounceMs(120, s)).toBe(120);
    expect(resolveSearchDebounceMs(120, undefined)).toBe(120);
    expect(resolveSearchDebounceMs(-5, s)).toBe(500);
    expect(resolveSearchDebounceMs(Number.NaN, s)).toBe(500);
    expect(resolveSearchDebounceMs(2.5, undefined)).toBe(300);
  });
});
