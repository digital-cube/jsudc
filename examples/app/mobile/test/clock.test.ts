import { setUdcStorage } from "@jsudc/react/headless";
import { afterEach, describe, expect, it } from "vitest";
import {
  applyFrozenNow,
  FROZEN_NOW_KEY,
  frozenNow,
  initClock,
  parseFrozenNow,
  setFrozenNow,
} from "../src/clock";

const AT = Date.parse("2026-10-27T11:00:00Z");

describe("the flows' frozen clock", () => {
  afterEach(() => {
    applyFrozenNow(null);
    setUdcStorage(null);
  });

  it("reads an ISO instant and nothing else", () => {
    expect(parseFrozenNow("2026-10-27T11:00:00Z")).toBe(AT);
    expect(parseFrozenNow("2026-10-27T12:00:00+01:00")).toBe(AT);
    expect(parseFrozenNow("tomorrow")).toBeNull();
    expect(parseFrozenNow("")).toBeNull();
    expect(parseFrozenNow(undefined)).toBeNull();
  });

  it("freezes Date.now, remembers it for a restart, and gives the real clock back", () => {
    const data = new Map<string, string>();
    setUdcStorage({ get: (k) => data.get(k) ?? null, set: (k, v) => data.set(k, v) });
    expect(setFrozenNow("2026-10-27T11:00:00Z")).toBe(AT);
    expect(Date.now()).toBe(AT);
    expect(data.get(FROZEN_NOW_KEY)).toBe("2026-10-27T11:00:00.000Z");
    // A restart: the real clock until the stored one is applied.
    applyFrozenNow(null);
    expect(Date.now()).not.toBe(AT);
    initClock();
    expect(Date.now()).toBe(AT);
    expect(frozenNow()).toBe(AT);
    expect(setFrozenNow(undefined)).toBeNull();
    expect(Date.now()).not.toBe(AT);
    expect(frozenNow()).toBeNull();
  });
});
