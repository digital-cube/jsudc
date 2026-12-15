import { describe, expect, it } from "vitest";
import { ColumnConfigSchema, resolveTableRowHeight, ViewConfigSchema } from "../src/index.js";

describe("column row_height (J7)", () => {
  it("is absent from a column that does not set it", () => {
    const c = ColumnConfigSchema.parse({ field: "name" });
    expect(c).not.toHaveProperty("row_height");
    const v = ViewConfigSchema.parse({ columns: [{ field: "name" }] });
    expect(v.columns[0]).not.toHaveProperty("row_height");
  });

  it("parses a positive number and refuses zero, a negative or a string", () => {
    expect(ColumnConfigSchema.parse({ field: "x", row_height: 52 }).row_height).toBe(52);
    expect(ColumnConfigSchema.safeParse({ field: "x", row_height: 0 }).success).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "x", row_height: -4 }).success).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "x", row_height: "52" }).success).toBe(false);
  });
});

describe("resolveTableRowHeight", () => {
  it("is the base when no drawn column sets a row_height", () => {
    expect(resolveTableRowHeight(40, [])).toBe(40);
    expect(resolveTableRowHeight(40, [{}, { row_height: undefined }])).toBe(40);
  });

  it("is the largest of the base and the drawn columns' row_height", () => {
    expect(resolveTableRowHeight(40, [{ row_height: 52 }])).toBe(52);
    expect(resolveTableRowHeight(40, [{ row_height: 52 }, { row_height: 64 }, {}])).toBe(64);
  });

  it("never goes under the base: a column asking for less changes nothing", () => {
    expect(resolveTableRowHeight(48, [{ row_height: 32 }])).toBe(48);
  });

  it("follows the drawn columns: the column left out gives the height back", () => {
    const columns = [{ id: "a" }, { id: "b", row_height: 52 }];
    const drawn = (hidden: string[]) => columns.filter((c) => !hidden.includes(c.id));
    expect(resolveTableRowHeight(40, drawn([]))).toBe(52);
    expect(resolveTableRowHeight(40, drawn(["b"]))).toBe(40);
  });

  it("skips a hidden: true column and values that are not positive finite numbers", () => {
    expect(resolveTableRowHeight(40, [{ row_height: 80, hidden: true }])).toBe(40);
    expect(
      resolveTableRowHeight(40, [
        { row_height: Number.NaN },
        { row_height: Number.POSITIVE_INFINITY },
        { row_height: "60" },
        { row_height: -1 },
      ]),
    ).toBe(40);
  });
});
