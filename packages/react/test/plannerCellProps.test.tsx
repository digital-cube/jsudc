// R10 (TCKY77Q2DW): `planner.cellProps`, a host's class, style, `data-*` and `title` on a day of
// one row: on the Day's cell, and in the Week on a box drawn only for the days it answers for.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { resetPlannerBoxWarnings } from "../src/planner/boxProps";
import type { PlannerCellProps, PlannerHostOptions } from "../src/planner/host";
import { barOf, bodyOf, frame, layOut, PEOPLE, renderPlanner, rowEl } from "./plannerFixture";

type CellProps = NonNullable<PlannerHostOptions["cellProps"]>;

/** Ana is away on the 15th and 16th, and says why; Mila's 17th is only marked. */
const away: CellProps = (day, row) => {
  if (row.value === "ana" && (day === "2027-03-15" || day === "2027-03-16")) {
    return { className: "away", title: "Ana: on leave", "data-away": "leave" };
  }
  return row.value === "mila" && day === "2027-03-17" ? { className: "marked" } : undefined;
};
const boxes = (who?: string) =>
  (who ? within(rowEl(who)) : screen).queryAllByTestId("planner-cell-box");
const dayCell = (who: string, day?: string) => {
  const cells = within(rowEl(who)).getAllByTestId("planner-day-cell");
  const el = day ? cells.find((c) => c.dataset.day === day) : cells[0];
  if (!el) throw new Error(`no cell ${who} ${day}`);
  return el;
};
const open = async (planner: PlannerHostOptions, block: Record<string, unknown> = {}) => {
  const page = renderPlanner({ planner: { rows: PEOPLE, ...planner }, block });
  await screen.findAllByTestId(/^planner-(bar|card)$/);
  return page;
};

let warn: MockInstance<typeof console.warn>;
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  resetPlannerBoxWarnings();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("cellProps in the Week", () => {
  it("draws a box for each day it answers for, on its column, and none for the others", async () => {
    await open({ cellProps: away });
    expect(boxes()).toHaveLength(3);
    const [first] = boxes("ana");
    expect(boxes("ana").map((b) => b.dataset.day)).toEqual(["2027-03-15", "2027-03-16"]);
    expect(first?.style.gridColumn).toBe("15 / span 1");
    expect(first?.classList.contains("away")).toBe(true);
    expect(first?.dataset.away).toBe("leave");
    expect(first?.getAttribute("title")).toBe("Ana: on leave");
  });

  it("undefined for every day: nothing is drawn, as without the option", async () => {
    await open({ cellProps: () => undefined });
    expect(boxes()).toHaveLength(0);
    // The backdrop and Ana's bar.
    expect(bodyOf("ana").children).toHaveLength(2);
  });

  it("is asked for the loaded days of the rows drawn, with the day's marks", async () => {
    const cellProps = vi.fn<CellProps>(() => undefined);
    await open({
      cellProps,
      nonWorkingDay: (d) => d === "2027-03-12",
      groups: [
        { key: "north", label: "North", rows: ["ana", "mila"] },
        { key: "south", label: "South", rows: ["zoran", "vesna"] },
      ],
      folded: ["south"],
    });
    expect(new Set(cellProps.mock.calls.map(([, row]) => row.value))).toEqual(
      new Set(["ana", "mila"]),
    );
    const days = new Set(cellProps.mock.calls.map(([day]) => day));
    expect(days.size).toBe(28);
    expect([...days][0]).toBe("2027-03-01");
    const ctxOf = (day: string) => cellProps.mock.calls.find(([d]) => d === day)?.[2];
    expect(ctxOf("2027-03-11")).toEqual({
      preset: "weeks",
      today: true,
      weekend: false,
      off: false,
    });
    expect(ctxOf("2027-03-12")).toMatchObject({ off: true, today: false });
    expect(ctxOf("2027-03-13")).toMatchObject({ weekend: true });
  });

  it("the box lies under the bars and over the shading", async () => {
    await open({ cellProps: () => ({ className: "away" }) });
    const box = boxes("ana")[0] as HTMLElement;
    const follows = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(box.compareDocumentPosition(barOf("1")) & follows).toBeTruthy();
    const backdrop = bodyOf("ana").querySelector(".udc-planner-backdrop") as HTMLElement;
    expect(backdrop.compareDocumentPosition(box) & follows).toBeTruthy();
  });

  it("what the planner sets is the planner's: a data-* is dropped with a warning, its place stays", async () => {
    await open({
      cellProps: (day) =>
        day === "2027-03-15"
          ? {
              "data-day": "mine",
              "data-today": "mine",
              "data-kept": "yes",
              style: { gridColumn: "1", color: "red" },
            }
          : undefined,
    });
    const box = boxes("ana")[0] as HTMLElement;
    expect(box.dataset).toMatchObject({ day: "2027-03-15", kept: "yes" });
    expect(box.dataset.today).toBeUndefined();
    expect(box.style.gridColumn).toBe("15 / span 1");
    expect(box.style.color).toBe("red");
    expect(warn.mock.calls.map(([m]) => m)).toEqual([
      expect.stringContaining('planner.cellProps returned "data-day"'),
      expect.stringContaining('planner.cellProps returned "data-today"'),
    ]);
  });

  it("without a title it is hidden from assistive technology and from the pointer", async () => {
    await open({ cellProps: away });
    const box = boxes("mila")[0] as HTMLElement;
    expect(box.getAttribute("aria-hidden")).toBe("true");
    expect(box.getAttribute("role")).toBeNull();
    expect(box.style.pointerEvents).toBe("none");
  });

  it("with a title it is a cell named by its row and day, the title its description", async () => {
    await open({ cellProps: away });
    const cell = within(rowEl("ana")).getByRole("gridcell", { name: /Ana.*March 15, 2027/ });
    expect(cell).toBe(boxes("ana")[0]);
    expect(cell).toHaveAccessibleDescription("Ana: on leave");
    expect(cell.getAttribute("aria-colindex")).toBe("16");
    // The tooltip needs the pointer.
    expect(cell.style.pointerEvents).toBe("auto");
  });

  it("the keyboard on that day reads the title once: from the cell that has the focus", async () => {
    await open({ cellProps: away });
    const head = within(rowEl("ana")).getByRole("rowheader");
    act(() => head.focus());
    for (let i = 0; i < 40 && document.activeElement !== null; i++) {
      const at = document.activeElement as HTMLElement;
      if (at.dataset.testid === "planner-cell" && at.dataset.day === "2027-03-15") break;
      fireEvent.keyDown(at, { key: "ArrowRight" });
    }
    const focus = document.activeElement as HTMLElement;
    expect(focus.dataset.day).toBe("2027-03-15");
    expect(focus).toHaveAccessibleDescription("Ana: on leave");
    expect(within(rowEl("ana")).getAllByRole("gridcell", { name: /March 15, 2027/ })).toEqual([
      focus,
    ]);
  });

  it("a titled box takes neither a pan nor a drop from the row", async () => {
    const restore = layOut(() => 752);
    const beforeChange = vi.fn(() => false as const);
    await open({ cellProps: away, beforeChange });
    const from = frame().scrollLeft;
    const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientY: 100 };
    const box = boxes("ana")[0] as HTMLElement;
    fireEvent.pointerDown(box, { ...ev, clientX: 500 });
    fireEvent.pointerMove(box, { ...ev, clientX: 400 });
    fireEvent.pointerUp(box, { ...ev, clientX: 400 });
    expect(frame().scrollLeft).toBe(from + 100);
    const doc = document as Document & { elementFromPoint: () => Element | null };
    doc.elementFromPoint = () => box;
    fireEvent.pointerDown(barOf("2"), { ...ev, clientX: 500 });
    fireEvent.pointerMove(document, { ...ev, clientX: 520 });
    fireEvent.pointerMove(document, { ...ev, clientX: 540 });
    fireEvent.pointerUp(document, { ...ev, clientX: 540 });
    await waitFor(() =>
      expect(beforeChange).toHaveBeenCalledWith(expect.objectContaining({ toRow: "ana" })),
    );
    restore();
  });

  it("another function, other boxes", async () => {
    const { setPlanner } = await open({ cellProps: away });
    setPlanner({ rows: PEOPLE, cellProps: (d) => (d === "2027-03-20" ? {} : undefined) });
    expect(boxes("ana").map((b) => b.dataset.day)).toEqual(["2027-03-20"]);
    setPlanner({ rows: PEOPLE });
    expect(boxes()).toHaveLength(0);
  });
});

describe("cellProps in the Day", () => {
  const styled: CellProps = (day, row, ctx): PlannerCellProps | undefined =>
    row.value === "ana"
      ? {
          className: "away",
          title: `${ctx.preset} ${day}`,
          "data-away": "leave",
          "data-weekend": "mine",
          style: { gridColumn: "4", color: "red" },
        }
      : undefined;

  it("one day: they go on the row's own cell, under the planner's", async () => {
    window.history.replaceState(null, "", "/?preset=day");
    await open({ cellProps: styled });
    const cell = dayCell("ana");
    expect(cell.className).toContain("udc-planner-day-cards");
    expect(cell.classList.contains("away")).toBe(true);
    expect(cell.dataset).toMatchObject({ away: "leave", day: "2027-03-11", today: "true" });
    expect(cell.dataset.weekend).toBeUndefined();
    expect(cell.style.color).toBe("red");
    expect(cell.style.gridColumn).toBe("1 / span 1");
    expect(cell).toHaveAccessibleName(/Ana.*March 11, 2027/);
    expect(cell).toHaveAccessibleDescription("day 2027-03-11");
    expect(dayCell("mila").classList.contains("away")).toBe(false);
    expect(boxes()).toHaveLength(0);
  });

  it("a range: each day's own", async () => {
    window.history.replaceState(null, "", "/?preset=day&date=2027-03-11&to=2027-03-13");
    const cellProps = vi.fn<CellProps>((day, row, ctx) =>
      row.value === "ana" && ctx.weekend ? { title: day } : undefined,
    );
    await open({ cellProps });
    expect(dayCell("ana", "2027-03-13").getAttribute("title")).toBe("2027-03-13");
    expect(dayCell("ana", "2027-03-13").style.gridColumn).toBe("3 / span 1");
    expect(dayCell("ana", "2027-03-12").getAttribute("title")).toBeNull();
    expect(new Set(cellProps.mock.calls.map(([day]) => day)).size).toBe(3);
  });
});
