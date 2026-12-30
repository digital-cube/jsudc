// R14 (TCKY77Q2DW): the planner with the host's `rows` and no `groups`, its `row_field` a lookup:
// one panel with no head, no fold-all, `hideEmptyRows` as with groups.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { PlannerHostOptions } from "../src/planner/host";
import { barOf, frame, PEOPLE, renderPlanner, rowEl, rowKeys } from "./plannerFixture";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

const open = async (planner: PlannerHostOptions = {}) => {
  const page = renderPlanner({ lookup: true, planner: { rows: PEOPLE, ...planner } });
  await screen.findAllByTestId("planner-bar");
  return page;
};

/** Drag Zoran's only bar over Ana's row; what comes back drops it. */
function dragRoofOverAna() {
  const doc = document as Document & { elementFromPoint: (x: number, y: number) => Element | null };
  const before = doc.elementFromPoint;
  doc.elementFromPoint = () => rowEl("ana");
  const ev = { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1 };
  fireEvent.pointerDown(barOf("2"), { ...ev, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(document, { ...ev, clientX: 60, clientY: 60 });
  fireEvent.pointerMove(document, { ...ev, clientX: 80, clientY: 80 });
  return () => {
    fireEvent.pointerUp(document, { ...ev, clientX: 80, clientY: 80 });
    doc.elementFromPoint = before;
  };
}

describe("rows by a lookup field, no groups", () => {
  it("one panel with no head holds every row of the host's, the empty one too", async () => {
    await open();
    expect(rowKeys()).toEqual(["ana", "mila", "zoran", "vesna"]);
    const panels = screen.getAllByTestId("planner-panel");
    expect(panels).toHaveLength(1);
    expect(panels[0]?.dataset.group).toBeUndefined();
    expect(within(frame()).queryByTestId("scroll-frame-panel-head")).toBeNull();
    expect(screen.queryByTestId("planner-group-toggle")).toBeNull();
    expect(within(rowEl("ana")).getByTestId("planner-bar").dataset.id).toBe("1");
  });

  it.each([undefined, "always", "on-hover"] as const)(
    "cornerFold %s: no fold-all in the corner",
    async (cornerFold) => {
      await open({ cornerFold });
      expect(screen.getByTestId("planner-today")).toBeTruthy();
      expect(screen.queryByTestId("planner-fold-all")).toBeNull();
    },
  );

  it("an empty `groups` list is no groups", async () => {
    await open({ groups: [] });
    expect(screen.getAllByTestId("planner-panel")).toHaveLength(1);
    expect(screen.queryByTestId("planner-fold-all")).toBeNull();
  });

  it("hideEmptyRows: only the rows with an item in the loaded window", async () => {
    await open({ hideEmptyRows: true });
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    expect(screen.getAllByTestId("planner-panel")).toHaveLength(1);
  });

  it("hideEmptyRows: the rows do not change during a drag and its write", async () => {
    let write: () => void = () => {};
    const { mock } = await open({
      hideEmptyRows: true,
      beforeChange: (c) => new Promise((done) => (write = () => done(c.patch))),
    });
    const drop = dragRoofOverAna();
    expect(screen.getByTestId("planner").dataset.dragging).toBe("");
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    drop();
    // Written, not yet answered: Roof is in Ana's row, Zoran's empty row is still there.
    await waitFor(() => expect(within(rowEl("ana")).getAllByTestId("planner-bar")).toHaveLength(2));
    expect(rowKeys()).toEqual(["ana", "mila", "zoran"]);
    await act(async () => write());
    await waitFor(() => expect(rowKeys()).toEqual(["ana", "mila"]));
    const sent = mock.calls.find((c) => c.action === "mutate")?.body.row;
    // A lookup takes one value, not a list.
    expect(sent).toMatchObject({ who: "ana" });
  });

  it('hideEmptyRows: "Move to…" offers every row, the hidden one too', async () => {
    await open({ hideEmptyRows: true });
    act(() => barOf("2").focus());
    fireEvent.keyDown(barOf("2"), { key: "m" });
    const dialog = await screen.findByTestId("planner-move-to-dialog");
    const select = within(dialog).getByTestId("planner-move-to-row");
    const values = [...select.querySelectorAll("option")].map((o) => o.value);
    for (const p of PEOPLE) expect(values).toContain(p.value);
  });
});
