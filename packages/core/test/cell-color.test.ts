import { describe, expect, it } from "vitest";
import { ColumnConfigSchema, ViewConfigSchema } from "../src/index.js";

describe("column cell_color (N10)", () => {
  it("accepts the shape of row_color on a column", () => {
    const v = ViewConfigSchema.parse({
      columns: [
        {
          field: "normal",
          cell_color: { field: "normal_own", rules: [{ value: true, bg: "info", color: "info" }] },
        },
      ],
    });
    expect(v.columns[0]?.cell_color).toEqual({
      field: "normal_own",
      rules: [{ value: true, bg: "info", color: "info" }],
    });
  });

  it("takes min / max, else and apply as row_color does", () => {
    const c = ColumnConfigSchema.parse({
      field: "score",
      cell_color: {
        apply: true,
        field: "score",
        rules: [{ min: 90, bg: "success" }, { max: 10, color: "danger" }, { else: true }],
      },
    });
    expect(c.cell_color?.rules).toHaveLength(3);
  });

  it("is absent from a column that does not set it", () => {
    expect(ColumnConfigSchema.parse({ field: "name" })).not.toHaveProperty("cell_color");
  });

  it("refuses a config with no field, an empty field, an unknown tone or no rules", () => {
    const bad = [
      { rules: [{ value: true, bg: "info" }] },
      { field: "", rules: [{ value: true, bg: "info" }] },
      { field: "x", rules: [{ value: true, bg: "purple" }] },
      { field: "x" },
    ];
    for (const cell_color of bad) {
      expect(ColumnConfigSchema.safeParse({ field: "n", cell_color }).success).toBe(false);
      expect(ViewConfigSchema.safeParse({ columns: [{ field: "n", cell_color }] }).success).toBe(
        false,
      );
    }
  });
});
