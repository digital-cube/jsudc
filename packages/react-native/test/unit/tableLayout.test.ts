// The table's column layout against several pane widths (spec 2026-11-30 §5.4): `width`, `fill`
// with `grow` and `min_width`, `hide_below`, `hidden`, soft-deleted fields, `row_height`,
// `default_column_width`, and the native pinned share.
import type { DescribeResponse } from "@jsudc/core";
import { SchemaDocSchema, ViewConfigSchema } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_ROW_HEIGHT, fitPinned, PIN_FLOOR, tableLayout } from "../../src/table/layout";

function describeOf(
  columns: Record<string, unknown>[],
  view: Record<string, unknown> = {},
  fields: Record<string, Record<string, unknown>> = {},
): Pick<DescribeResponse, "view" | "schema"> {
  const all: Record<string, Record<string, unknown>> = {};
  for (const c of columns) all[c.field as string] = { type: "string" };
  return {
    schema: SchemaDocSchema.parse({ version: "v1", fields: { ...all, ...fields } }),
    view: ViewConfigSchema.parse({ columns, ...view }),
  } as Pick<DescribeResponse, "view" | "schema">;
}

const widths = (l: ReturnType<typeof tableLayout>) =>
  Object.fromEntries([...l.left, ...l.center, ...l.right].map((c) => [c.id, c.width]));

describe("tableLayout", () => {
  it("fixed widths, the view's default_column_width for a column without one, row_height as dp", () => {
    const l = tableLayout(
      describeOf([{ field: "a", width: 120 }, { field: "b" }], {
        default_column_width: 140,
        row_height: 34,
      }),
      400,
    );
    expect(widths(l)).toEqual({ a: 120, b: 140 });
    expect(l.totalWidth).toBe(260);
    expect(l.rowHeight).toBe(34);
    expect(tableLayout(describeOf([{ field: "a" }]), 400).rowHeight).toBe(DEFAULT_ROW_HEIGHT);
  });

  it("J5: column_resize.layout and a column's max_width are accepted and ignored", () => {
    const l = tableLayout(
      describeOf(
        [
          { field: "a", width: 120, max_width: 192 },
          { field: "b", max_width: 100 },
        ],
        { default_column_width: 140, column_resize: { layout: "auto" } },
      ),
      400,
    );
    expect(widths(l)).toEqual({ a: 120, b: 140 });
  });

  it("J7: a shown column's row_height raises the rows; hidden, hide_below or hidden_by_default, it does not", () => {
    expect(
      tableLayout(describeOf([{ field: "a" }, { field: "b", row_height: 52 }]), 400).rowHeight,
    ).toBe(52);
    // Never lower than the view's (or the default).
    expect(
      tableLayout(describeOf([{ field: "a", row_height: 30 }], { row_height: 40 }), 400).rowHeight,
    ).toBe(40);
    expect(tableLayout(describeOf([{ field: "a", row_height: 30 }]), 400).rowHeight).toBe(
      DEFAULT_ROW_HEIGHT,
    );
    const tall = { field: "b", row_height: 60 };
    expect(
      tableLayout(describeOf([{ field: "a" }, { ...tall, hidden: true }]), 400).rowHeight,
    ).toBe(DEFAULT_ROW_HEIGHT);
    expect(
      tableLayout(describeOf([{ field: "a" }, { ...tall, hide_below: 600 }]), 400).rowHeight,
    ).toBe(DEFAULT_ROW_HEIGHT);
    expect(
      tableLayout(describeOf([{ field: "a" }, { ...tall, hide_below: 600 }]), 800).rowHeight,
    ).toBe(60);
    expect(
      tableLayout(
        describeOf([{ field: "a" }, { ...tall, hidden_by_default: true }], {
          column_visibility: true,
        }),
        400,
      ).rowHeight,
    ).toBe(DEFAULT_ROW_HEIGHT);
  });

  it("a fill column takes what the pane has left, at every width, never under its min_width", () => {
    const d = describeOf([
      { field: "a", width: 100 },
      { field: "b", width: "fill", min_width: 150 },
      { field: "c", width: 80 },
    ]);
    expect(widths(tableLayout(d, 411))).toEqual({ a: 100, b: 231, c: 80 });
    expect(widths(tableLayout(d, 800))).toEqual({ a: 100, b: 620, c: 80 });
    expect(tableLayout(d, 800).totalWidth).toBe(800);
    // A narrow pane: the floor, and the table scrolls sideways.
    expect(widths(tableLayout(d, 300))).toEqual({ a: 100, b: 150, c: 80 });
    // Not measured yet: the floor.
    expect(widths(tableLayout(d, null))).toEqual({ a: 100, b: 150, c: 80 });
  });

  it("J4: column_visibility on leaves a hidden_by_default column out; off, the options are ignored", () => {
    const columns = [
      { field: "a", width: 100, hideable: false },
      { field: "b", width: "fill", min_width: 50 },
      { field: "c", width: 80, hidden_by_default: true },
    ];
    const on = describeOf(columns, { column_visibility: { enabled: true } });
    expect(widths(tableLayout(on, 400))).toEqual({ a: 100, b: 300 });
    const off = describeOf(columns);
    expect(widths(tableLayout(off, 400))).toEqual({ a: 100, b: 220, c: 80 });
  });

  it("several fill columns share by grow", () => {
    const d = describeOf([
      { field: "a", width: "fill", grow: 1, min_width: 50 },
      { field: "b", width: "fill", grow: 3, min_width: 50 },
    ]);
    expect(widths(tableLayout(d, 400))).toEqual({ a: 100, b: 300 });
  });

  it("hide_below drops a column on a narrower pane; the fill column takes its width back", () => {
    const d = describeOf([
      { field: "a", width: 100 },
      { field: "b", width: "fill", min_width: 100 },
      { field: "c", width: 120, hide_below: 600 },
    ]);
    const phone = tableLayout(d, 411);
    expect(phone.center.map((c) => c.id)).toEqual(["a", "b"]);
    expect(widths(phone)).toEqual({ a: 100, b: 311 });
    const tablet = tableLayout(d, 800);
    expect(tablet.center.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(widths(tablet)).toEqual({ a: 100, b: 580, c: 120 });
    // Unmeasured: nothing hidden.
    expect(tableLayout(d, null).center.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("hidden columns and soft-deleted fields are not columns", () => {
    const d = describeOf(
      [{ field: "a" }, { field: "b", hidden: true }, { field: "c" }],
      {},
      { c: { type: "string", deleted: true } },
    );
    expect(tableLayout(d, 400).center.map((c) => c.id)).toEqual(["a"]);
  });

  it("groups the pinned columns; on a wide pane they keep their widths", () => {
    const d = describeOf([
      { field: "pib", pin: "left", width: 110 },
      { field: "name", pin: "left", width: 320 },
      { field: "city", width: 140 },
      { field: "more", pin: "right", width: 60 },
    ]);
    const l = tableLayout(d, 1024);
    expect(l.left.map((c) => c.id)).toEqual(["pib", "name"]);
    expect(l.center.map((c) => c.id)).toEqual(["city"]);
    expect(l.right.map((c) => c.id)).toEqual(["more"]);
    expect([l.leftWidth, l.rightWidth, l.totalWidth]).toEqual([430, 60, 630]);
  });

  it("on a phone the pinned columns take at most 60 % of the pane, the widest giving way", () => {
    // companies: pib 110 + name 320 on a 411 dp Pixel 7 → 246 dp together.
    const d = describeOf([
      { field: "pib", pin: "left", width: 110 },
      { field: "name", pin: "left", width: 320 },
      { field: "city", width: 140 },
    ]);
    const l = tableLayout(d, 411);
    expect(l.left.map((c) => c.id)).toEqual(["pib", "name"]);
    expect(widths(l)).toEqual({ pib: 110, name: 136, city: 140 });
    expect(l.leftWidth).toBeLessThanOrEqual(Math.floor(411 * 0.6));
  });
});

describe("tableLayout with pin_above (Q5)", () => {
  const ids = (cs: { id: string }[]) => cs.map((c) => c.id);
  const drawn = (l: ReturnType<typeof tableLayout>) => ids([...l.left, ...l.center, ...l.right]);
  const devices = describeOf([
    { field: "model", pin: "left", pin_above: 640, width: 235 },
    { field: "serial", pin: "left", pin_above: 640, width: 124 },
    { field: "customer", width: 200 },
    { field: "status", width: 200 },
    { field: "more", pin: "right", pin_above: 640, width: 60 },
  ]);

  it("under it nothing is pinned: the same places, at the columns' own widths", () => {
    const l = tableLayout(devices, 390);
    expect([l.left, l.right]).toEqual([[], []]);
    expect(ids(l.center)).toEqual(["model", "serial", "customer", "status", "more"]);
    // No PIN_SHARE fitting of columns that are not pinned.
    expect(widths(l)).toMatchObject({ model: 235, serial: 124 });
    expect([l.leftWidth, l.rightWidth]).toEqual([0, 0]);
  });

  it("from it on they are pinned, the threshold itself included", () => {
    expect(ids(tableLayout(devices, 639).left)).toEqual([]);
    const l = tableLayout(devices, 640);
    expect(ids(l.left)).toEqual(["model", "serial"]);
    expect(ids(l.right)).toEqual(["more"]);
    expect(drawn(l)).toEqual(drawn(tableLayout(devices, 390)));
  });

  it("above it the pinned columns are still held to PIN_SHARE", () => {
    const d = describeOf([
      { field: "model", pin: "left", pin_above: 300, width: 235 },
      { field: "serial", pin: "left", pin_above: 300, width: 124 },
      { field: "customer", width: 200 },
    ]);
    const l = tableLayout(d, 390);
    expect(ids(l.left)).toEqual(["model", "serial"]);
    expect(l.leftWidth).toBeLessThanOrEqual(Math.floor(390 * 0.6));
  });

  it("a column the view lists later still comes first when it is not pinned", () => {
    const d = describeOf([
      { field: "more", pin: "right", pin_above: 640 },
      { field: "customer" },
      { field: "model", pin: "left", pin_above: 640 },
    ]);
    expect(ids(tableLayout(d, 390).center)).toEqual(["model", "customer", "more"]);
  });

  it("only that column gives way: a plain pin stays, and pin_above without pin does nothing", () => {
    const d = describeOf([
      { field: "model", pin: "left", width: 90 },
      { field: "customer", pin_above: 200 },
      { field: "serial", pin: "left", pin_above: 640, width: 90 },
    ]);
    const l = tableLayout(d, 390);
    expect(ids(l.left)).toEqual(["model"]);
    expect(ids(l.center)).toEqual(["serial", "customer"]);
  });

  it("before a measure it is not pinned", () => {
    expect(tableLayout(devices, null).left).toEqual([]);
  });
});

describe("fitPinned", () => {
  it("changes nothing when the group fits, or before a measure", () => {
    const cols = [
      { id: "a", width: 80 },
      { id: "b", width: 90 },
    ];
    expect(fitPinned(cols, 411).widths).toEqual({ a: 80, b: 90 });
    expect(fitPinned(cols, null).widths).toEqual({ a: 80, b: 90 });
  });

  it("shaves the widest first, then several together, down to the floor", () => {
    const { widths } = fitPinned(
      [
        { id: "a", width: 200 },
        { id: "b", width: 190 },
        { id: "c", width: 60 },
      ],
      400,
    );
    // Budget 240: c keeps 60 (under the floor already), a and b share 180.
    expect(widths).toEqual({ a: 90, b: 90, c: 60 });
  });

  it("unpins the last columns when even their floors do not fit", () => {
    const { widths, unpinned } = fitPinned(
      [
        { id: "a", width: 120 },
        { id: "b", width: 120 },
        { id: "c", width: 120 },
      ],
      300,
    );
    // Budget 180: two floors (176) fit, three do not.
    expect([...unpinned]).toEqual(["c"]);
    expect(widths).toEqual({ a: 90, b: 90 });
    expect(widths.a).toBeGreaterThanOrEqual(PIN_FLOOR);
  });
});
