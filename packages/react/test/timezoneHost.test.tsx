import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BROWSER_TZ,
  TimezoneProvider,
  type TimezoneState,
  TZ_STORAGE_KEY,
  useTimezone,
} from "../src/time/timezone";

/*
 * TCK5NQ69C6: the host owns the display zone (a preference of the user's account), the way
 * `UdcI18nProvider locale` owns the locale: `TimezoneProvider zone={…} onPick={…}`.
 */

const native = Intl.DateTimeFormat.prototype.resolvedOptions;
/** The browser is in `timeZone`, as far as `browserZone()` can tell. */
function browserIn(timeZone: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...native.call(this), timeZone };
  });
}

let seen: TimezoneState;
function Probe() {
  seen = useTimezone();
  return <span data-testid="zone">{seen.timeZone}</span>;
}

let mounts = 0;
/** Counts its mounts: a re-render does not. */
function Counted() {
  useState(() => ++mounts);
  return null;
}

describe("TimezoneProvider zone (controlled by the host)", () => {
  beforeEach(() => browserIn("America/New_York"));
  afterEach(() => vi.restoreAllMocks());

  it("shows the host's zone, not the browser's, and never touches udc-tz", () => {
    const get = vi.spyOn(Storage.prototype, "getItem");
    render(
      <TimezoneProvider zone="Asia/Kathmandu">
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen.timeZone).toBe("Asia/Kathmandu");
    expect(seen.browserZone).toBe("America/New_York");
    expect(seen.followsBrowser).toBe(false);
    expect(seen.controlled).toBe(true);
    expect(get.mock.calls.filter(([key]) => key === TZ_STORAGE_KEY)).toEqual([]);
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBeNull();
  });

  it("wins over a stored pick, which stays as it was", () => {
    localStorage.setItem(TZ_STORAGE_KEY, "Europe/Belgrade");
    render(
      <TimezoneProvider zone="Asia/Kathmandu">
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen.timeZone).toBe("Asia/Kathmandu");
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBe("Europe/Belgrade");
  });

  it("setTimeZone and setPickerOpen do nothing: the host owns the zone and its picker", () => {
    render(
      <TimezoneProvider zone="Asia/Kathmandu">
        <Probe />
      </TimezoneProvider>,
    );
    act(() => {
      seen.setTimeZone("Asia/Tokyo");
      seen.setTimeZone(BROWSER_TZ);
      seen.setPickerOpen(true);
    });
    expect(seen.timeZone).toBe("Asia/Kathmandu");
    expect(seen.pickerOpen).toBe(false);
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBeNull();
  });

  it("a new zone re-renders in it, without a remount", () => {
    mounts = 0;
    const { rerender } = render(
      <TimezoneProvider zone="Asia/Kathmandu">
        <Probe />
        <Counted />
      </TimezoneProvider>,
    );
    const node = screen.getByTestId("zone");
    rerender(
      <TimezoneProvider zone="Asia/Tokyo">
        <Probe />
        <Counted />
      </TimezoneProvider>,
    );
    expect(screen.getByTestId("zone")).toBe(node);
    expect(node).toHaveTextContent("Asia/Tokyo");
    expect(mounts).toBe(1);
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBeNull();
  });

  it("an invalid zone is the browser's; an old name is today's", () => {
    const { rerender } = render(
      <TimezoneProvider zone="Mars/Olympus_Mons">
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen.timeZone).toBe("America/New_York");
    expect(seen.controlled).toBe(true);
    rerender(
      <TimezoneProvider zone="Asia/Katmandu">
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen.timeZone).toBe("Asia/Kathmandu");
  });

  it("onPick is the host's latest function, behind a stable context value", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(
      <TimezoneProvider zone="Asia/Kathmandu" onPick={first}>
        <Probe />
      </TimezoneProvider>,
    );
    const before = seen;
    rerender(
      <TimezoneProvider zone="Asia/Kathmandu" onPick={second}>
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen).toBe(before);
    seen.onPick?.();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe("TimezoneProvider without zone: as before", () => {
  afterEach(() => vi.restoreAllMocks());

  it("follows the browser, then stores the user's pick under udc-tz; no onPick", () => {
    browserIn("America/New_York");
    render(
      <TimezoneProvider>
        <Probe />
      </TimezoneProvider>,
    );
    expect(seen).toMatchObject({
      timeZone: "America/New_York",
      followsBrowser: true,
      controlled: false,
      onPick: null,
    });
    act(() => seen.setTimeZone("Asia/Kathmandu"));
    expect(seen.timeZone).toBe("Asia/Kathmandu");
    expect(localStorage.getItem(TZ_STORAGE_KEY)).toBe("Asia/Kathmandu");
    act(() => seen.setPickerOpen(true));
    expect(seen.pickerOpen).toBe(true);
  });
});
