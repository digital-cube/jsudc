import { describe, expect, it } from "vitest";
import {
  COLUMN_LAYOUT_DEFAULT,
  ColumnConfigSchema,
  resolveColumnResize,
  ViewConfigSchema,
} from "../src/index.js";

describe("column_resize.layout (J5)", () => {
  it("is not added to a block that does not set it, and resolves to fixed", () => {
    const v = ViewConfigSchema.parse({ column_resize: { min_width: 80 } });
    expect(v.column_resize).not.toHaveProperty("layout");
    expect(resolveColumnResize(v).layout).toBe("fixed");
    expect(resolveColumnResize(ViewConfigSchema.parse({})).layout).toBe(COLUMN_LAYOUT_DEFAULT);
    expect(resolveColumnResize(ViewConfigSchema.parse({ column_resize: false })).layout).toBe(
      "fixed",
    );
  });

  it("takes fixed and auto and refuses anything else", () => {
    const parse = (layout: unknown) => ViewConfigSchema.safeParse({ column_resize: { layout } });
    expect(parse("auto").data?.column_resize?.layout).toBe("auto");
    expect(parse("fixed").data?.column_resize?.layout).toBe("fixed");
    expect(parse("content").success).toBe(false);
    expect(parse(true).success).toBe(false);
    expect(
      resolveColumnResize(ViewConfigSchema.parse({ column_resize: { layout: "auto" } })).layout,
    ).toBe("auto");
  });
});

describe("column max_width (J5)", () => {
  it("parses a column without it exactly as before", () => {
    expect(ColumnConfigSchema.parse({ field: "a", width: 90 })).toEqual({ field: "a", width: 90 });
  });

  it("takes a positive px value with any width, and refuses anything else", () => {
    expect(ColumnConfigSchema.parse({ field: "a", max_width: 192 }).max_width).toBe(192);
    expect(ColumnConfigSchema.safeParse({ field: "a", width: 120, max_width: 192 }).success).toBe(
      true,
    );
    expect(
      ColumnConfigSchema.safeParse({ field: "a", width: "fill", min_width: 100, max_width: 192 })
        .success,
    ).toBe(true);
    expect(ColumnConfigSchema.safeParse({ field: "a", max_width: 0 }).success).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "a", max_width: "192px" }).success).toBe(false);
  });

  it("refuses a px width over it and a fill floor over it", () => {
    const over = ColumnConfigSchema.safeParse({ field: "a", width: 300, max_width: 192 });
    expect(over.success).toBe(false);
    expect(over.error?.issues[0]?.path).toEqual(["width"]);
    const floor = ColumnConfigSchema.safeParse({
      field: "a",
      width: "fill",
      min_width: 250,
      max_width: 192,
    });
    expect(floor.success).toBe(false);
    expect(floor.error?.issues[0]?.path).toEqual(["max_width"]);
  });

  it("is the column's drag ceiling and lowers the table's floor", () => {
    const v = ViewConfigSchema.parse({});
    expect(resolveColumnResize(v, { max_width: 192 })).toMatchObject({
      min_width: 60,
      max_width: 192,
    });
    // Under the table's floor: the column's cap wins, the floor comes down to it.
    expect(resolveColumnResize(v, { max_width: 40 })).toMatchObject({
      min_width: 40,
      max_width: 40,
    });
    // Over the table's ceiling: the table's ceiling still bounds a drag.
    expect(resolveColumnResize(v, { max_width: 1000 }).max_width).toBe(800);
    // No table ceiling: the column's cap.
    const open = ViewConfigSchema.parse({ column_resize: { max_width: null } });
    expect(resolveColumnResize(open, { max_width: 300 }).max_width).toBe(300);
    expect(resolveColumnResize(open, {}).max_width).toBeNull();
  });
});
