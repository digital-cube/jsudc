import { describe, expect, it } from "vitest";
import {
  COLUMN_RESIZE_DEFAULTS,
  ColumnConfigSchema,
  ColumnResizeConfigSchema,
  resolveColumnResize,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.column_resize", () => {
  it("is absent from a view that does not set it, and resolves to the defaults: on", () => {
    const v = ViewConfigSchema.parse({});
    expect(v.column_resize).toBeUndefined();
    expect(resolveColumnResize(v)).toEqual({
      enabled: true,
      min_width: 60,
      max_width: 800,
      persist: "local",
      keyboard_step: 16,
      reset_on_double_click: true,
      layout: "fixed",
    });
    expect(resolveColumnResize(v)).toEqual({ ...COLUMN_RESIZE_DEFAULTS, layout: "fixed" });
  });

  it("fills every key a partial block leaves out", () => {
    const v = ViewConfigSchema.parse({ column_resize: { max_width: null, persist: "none" } });
    expect(v.column_resize).toEqual({
      ...COLUMN_RESIZE_DEFAULTS,
      max_width: null,
      persist: "none",
    });
  });

  it("takes false as { enabled: false } and true as the defaults", () => {
    expect(ViewConfigSchema.parse({ column_resize: false }).column_resize).toEqual({
      ...COLUMN_RESIZE_DEFAULTS,
      enabled: false,
    });
    expect(ColumnResizeConfigSchema.parse(true)).toEqual(COLUMN_RESIZE_DEFAULTS);
  });

  it("refuses bad values", () => {
    const bad = (column_resize: unknown) => ViewConfigSchema.safeParse({ column_resize }).success;
    expect(bad("yes")).toBe(false);
    expect(bad({ enabled: "no" })).toBe(false);
    expect(bad({ min_width: 0 })).toBe(false);
    expect(bad({ max_width: -1 })).toBe(false);
    expect(bad({ keyboard_step: 0 })).toBe(false);
    expect(bad({ persist: "server" })).toBe(false);
    expect(bad({ reset_on_double_click: 1 })).toBe(false);
    // A ceiling under the floor.
    expect(bad({ min_width: 200, max_width: 100 })).toBe(false);
    expect(bad({ min_width: 100, max_width: 100 })).toBe(true);
  });
});

describe("column resizable", () => {
  it("parses a column without it exactly as before", () => {
    expect(ColumnConfigSchema.parse({ field: "key", width: 90 })).toEqual({
      field: "key",
      width: 90,
    });
  });

  it("takes a boolean and refuses anything else", () => {
    expect(ColumnConfigSchema.parse({ field: "key", resizable: false }).resizable).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "key", resizable: "no" }).success).toBe(false);
  });
});

describe("resolveColumnResize", () => {
  const view = (column_resize?: unknown) =>
    ViewConfigSchema.parse(column_resize === undefined ? {} : { column_resize });

  it("a column follows the table unless it sets resizable, which wins both ways", () => {
    expect(resolveColumnResize(view(), {}).enabled).toBe(true);
    expect(resolveColumnResize(view(), { resizable: false }).enabled).toBe(false);
    expect(resolveColumnResize(view(false), {}).enabled).toBe(false);
    expect(resolveColumnResize(view(false), { resizable: true }).enabled).toBe(true);
  });

  it("a column's own min_width is its floor; the ceiling is never under it", () => {
    expect(resolveColumnResize(view(), {}).min_width).toBe(60);
    expect(resolveColumnResize(view(), { min_width: 240 }).min_width).toBe(240);
    const tight = view({ min_width: 40, max_width: 200 });
    expect(resolveColumnResize(tight, { min_width: 300 })).toMatchObject({
      min_width: 300,
      max_width: 300,
    });
    expect(resolveColumnResize(view({ max_width: null }), { min_width: 300 }).max_width).toBeNull();
  });

  it("reads a raw (unparsed) block too", () => {
    expect(resolveColumnResize({ column_resize: false }).enabled).toBe(false);
    expect(resolveColumnResize({ column_resize: { keyboard_step: 8 } }).keyboard_step).toBe(8);
  });
});
