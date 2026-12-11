// The table header's drawing options (J3): `sort_indicator` and `column_dividers`.
import { describe, expect, it } from "vitest";
import {
  resolveTableHeader,
  SORT_INDICATOR_MODES,
  SortIndicatorSchema,
  TABLE_HEADER_DEFAULTS,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.sort_indicator and view.column_dividers", () => {
  it("stay absent from a view that does not set them, which resolves to today's look", () => {
    const v = ViewConfigSchema.parse({});
    expect(v.sort_indicator).toBeUndefined();
    expect(v.column_dividers).toBeUndefined();
    expect("sort_indicator" in v).toBe(false);
    expect("column_dividers" in v).toBe(false);
    expect(resolveTableHeader(v)).toEqual({ sort_indicator: "sorted", column_dividers: false });
    expect(resolveTableHeader(v)).toEqual(TABLE_HEADER_DEFAULTS);
  });

  it("parses both values of sort_indicator and a boolean column_dividers", () => {
    expect(SORT_INDICATOR_MODES).toEqual(["always", "sorted"]);
    for (const mode of SORT_INDICATOR_MODES) {
      const v = ViewConfigSchema.parse({ sort_indicator: mode });
      expect(v.sort_indicator).toBe(mode);
      expect(resolveTableHeader(v).sort_indicator).toBe(mode);
    }
    const v = ViewConfigSchema.parse({ sort_indicator: "always", column_dividers: true });
    expect(resolveTableHeader(v)).toEqual({ sort_indicator: "always", column_dividers: true });
    expect(
      resolveTableHeader(ViewConfigSchema.parse({ column_dividers: false })).column_dividers,
    ).toBe(false);
  });

  it("sit beside column_resize, each on its own", () => {
    const v = ViewConfigSchema.parse({ column_resize: false, column_dividers: true });
    expect(v.column_resize?.enabled).toBe(false);
    expect(v.column_dividers).toBe(true);
    expect(v.sort_indicator).toBeUndefined();
  });

  it("refuses bad values", () => {
    const ok = (view: unknown) => ViewConfigSchema.safeParse(view).success;
    expect(ok({ sort_indicator: "hover" })).toBe(false);
    expect(ok({ sort_indicator: true })).toBe(false);
    expect(ok({ column_dividers: "yes" })).toBe(false);
    expect(ok({ column_dividers: 1 })).toBe(false);
    expect(SortIndicatorSchema.safeParse("sorted").success).toBe(true);
  });
});
