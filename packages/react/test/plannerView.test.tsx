// R11 (TCKY77Q2DW): the days in sight, their week and whether the strip stands on today, in
// `PlannerView` (`onViewChange`, `handle.getView`). The real scroll is the example app's Cypress
// spec; here a column is 56px, the row heads 192px, and the frame shows ten whole days.
import { act, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlannerHandle, PlannerHostOptions, PlannerView } from "../src/planner/host";
import { COL, frame, layOut, nextFrame, ROW_HEAD, renderPlanner } from "./plannerFixture";

const TEN_DAYS = ROW_HEAD + 10 * COL;
/** Where the strip opens: Tuesday 9 March, two days before today, its ninth day. */
const OPEN = 8 * COL;

const observers = new Set<() => void>();
class Observer {
  constructor(private cb: () => void) {}
  observe() {
    observers.add(this.cb);
  }
  unobserve() {}
  disconnect() {
    observers.delete(this.cb);
  }
}

let width = TEN_DAYS;
let restore = () => {};
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  observers.clear();
  vi.stubGlobal("ResizeObserver", Observer);
  width = TEN_DAYS;
  restore = layOut(() => width);
});
afterEach(() => {
  restore();
  vi.unstubAllGlobals();
});

async function open(planner: PlannerHostOptions = {}, block: Record<string, unknown> = {}) {
  const views: PlannerView[] = [];
  const handle = createRef<PlannerHandle>();
  renderPlanner({
    planner: { handle, onViewChange: (v) => views.push(v), ...planner },
    block: { load_weeks: 0, ...block },
  });
  await screen.findByTestId("planner-frame");
  await nextFrame();
  return { views, handle };
}
async function scrollTo(...lefts: number[]) {
  act(() => {
    for (const left of lefts) frame().scrollLeft = left;
  });
  await nextFrame();
}
const MARCH_9_18 = { from: "2027-03-09", to: "2027-03-18", week: 10, year: 2027 };

describe("the Week's days in sight", () => {
  it("on mount: told once, with the days in sight, their week and that it stands on today", async () => {
    const { views, handle } = await open();
    expect(frame().scrollLeft).toBe(OPEN);
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ preset: "weeks", visible: MARCH_9_18, atToday: true });
    expect(handle.current?.getView()).toEqual(views[0]);
  });

  it("a scroll tells the whole days in sight: one cut at the row heads is not among them", async () => {
    const { views, handle } = await open();
    await scrollTo(OPEN + 30);
    expect(views).toHaveLength(2);
    expect(views[1]).toMatchObject({
      visible: { from: "2027-03-10", to: "2027-03-18", week: 10 },
      atToday: false,
    });
    expect(handle.current?.getView()).toEqual(views[1]);
    await scrollTo(14 * COL);
    expect(views.at(-1)?.visible).toEqual({
      from: "2027-03-15",
      to: "2027-03-24",
      week: 11,
      year: 2027,
    });
  });

  it("a scroll that changes neither is not told", async () => {
    const { views } = await open();
    await scrollTo(OPEN + 30);
    await scrollTo(OPEN + 45);
    expect(views).toHaveLength(2);
  });

  it("several scrolls in a frame are told once, where the last one left it", async () => {
    const { views } = await open();
    await scrollTo(OPEN + 60, OPEN + 120, OPEN + 2 * COL);
    expect(views).toHaveLength(2);
    expect(views[1]?.visible?.from).toBe("2027-03-11");
  });

  it("within 1px it stands on today, and a day cut by 1px is whole", async () => {
    const { views } = await open();
    await scrollTo(OPEN + 1);
    await scrollTo(OPEN - 1);
    expect(views).toHaveLength(1);
    await scrollTo(OPEN + 2);
    expect(views.at(-1)?.atToday).toBe(false);
  });

  it("handle.today() stands on today again", async () => {
    const { views, handle } = await open();
    await scrollTo(0);
    expect(views.at(-1)).toMatchObject({
      visible: { from: "2027-03-01", week: 9 },
      atToday: false,
    });
    act(() => handle.current?.today());
    await nextFrame();
    expect(views.at(-1)).toMatchObject({ visible: MARCH_9_18, atToday: true });
  });

  it("a strip that ends before today() can reach its place stands on today at its end", async () => {
    // Two weeks from 1 March, today (the 11th) asked for at the left edge: only its end is reached.
    const { views } = await open({}, { weeks: 2, today_offset_days: 0 });
    expect(frame().scrollLeft).toBe(4 * COL);
    expect(views.at(-1)).toMatchObject({
      visible: { from: "2027-03-05", to: "2027-03-14" },
      atToday: true,
    });
  });

  it("weeks loaded at the left end: the days on screen are the same, nothing is told", async () => {
    const { views } = await open({}, { load_weeks: 2 });
    await scrollTo(3 * COL);
    expect(views.at(-1)?.visible?.from).toBe("2027-03-04");
    const told = views.length;
    await waitFor(() => expect(screen.getByTestId("planner").dataset.from).toBe("2027-02-15"));
    await nextFrame();
    expect(frame().scrollLeft).toBe(17 * COL);
    expect(views).toHaveLength(told);
  });

  it("a narrower frame shows fewer days; one not laid out has none in sight", async () => {
    const { views, handle } = await open();
    const resize = async (px: number) => {
      width = px;
      act(() => {
        for (const cb of observers) cb();
      });
      await nextFrame();
    };
    await resize(ROW_HEAD + 7 * COL);
    expect(views.at(-1)).toMatchObject({
      visible: { from: "2027-03-09", to: "2027-03-15" },
      atToday: true,
    });
    await resize(0);
    expect(handle.current?.getView()).toMatchObject({ visible: null, atToday: false });
  });
});

describe("the Day's", () => {
  it("one day, today: that day and its week; another day is not today", async () => {
    window.history.replaceState(null, "", "/?preset=day");
    const { views, handle } = await open();
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      preset: "day",
      visible: { from: "2027-03-11", to: "2027-03-11", week: 10, year: 2027 },
      atToday: true,
    });
    act(() => handle.current?.step(1));
    await waitFor(() => expect(views.at(-1)?.visible?.from).toBe("2027-03-12"));
    expect(views.at(-1)?.atToday).toBe(false);
  });

  it("a range: all of its days, and not today though it holds it", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11&to=2027-03-15");
    const { views } = await open();
    expect(views.at(-1)).toMatchObject({
      visible: { from: "2027-03-11", to: "2027-03-15", week: 10 },
      atToday: false,
    });
    const told = views.length;
    await scrollTo(COL);
    expect(views).toHaveLength(told);
  });

  it("from the Week to the Day and back: the days of each", async () => {
    const { views, handle } = await open();
    act(() => handle.current?.setPreset("day"));
    await waitFor(() => expect(views.at(-1)?.preset).toBe("day"));
    expect(views.at(-1)?.visible).toMatchObject({ from: "2027-03-11", to: "2027-03-11" });
    act(() => handle.current?.setPreset("weeks"));
    await waitFor(() => expect(views.at(-1)?.preset).toBe("weeks"));
    await nextFrame();
    expect(views.at(-1)).toMatchObject({ visible: MARCH_9_18, atToday: true });
  });
});
