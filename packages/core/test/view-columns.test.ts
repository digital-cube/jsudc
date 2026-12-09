import { describe, expect, it } from "vitest";
import {
  COLUMNS_MODES,
  ColumnConfigSchema,
  DATETIME_OFFSET_MODES,
  ViewConfigSchema,
} from "../src/index.js";

describe("a column left out of the table", () => {
  it("parses hidden: true on a column config", () => {
    expect(ColumnConfigSchema.parse({ field: "folder_id", hidden: true })).toEqual({
      field: "folder_id",
      hidden: true,
    });
  });

  it("refuses a hidden that is not a boolean", () => {
    expect(ColumnConfigSchema.safeParse({ field: "a", hidden: "yes" }).success).toBe(false);
  });

  it("parses columns_mode listed and all, and leaves it out by default", () => {
    expect(COLUMNS_MODES).toEqual(["all", "listed"]);
    expect(ViewConfigSchema.parse({ columns_mode: "listed" }).columns_mode).toBe("listed");
    expect(ViewConfigSchema.parse({ columns_mode: "all" }).columns_mode).toBe("all");
    expect(ViewConfigSchema.parse({}).columns_mode).toBeUndefined();
    expect(ViewConfigSchema.safeParse({ columns_mode: "some" }).success).toBe(false);
  });
});

describe("a datetime column's offset (datetime_offset)", () => {
  it("parses ambiguous, always and never", () => {
    expect(DATETIME_OFFSET_MODES).toEqual(["ambiguous", "always", "never"]);
    for (const mode of DATETIME_OFFSET_MODES) {
      expect(ColumnConfigSchema.parse({ field: "at", datetime_offset: mode }).datetime_offset).toBe(
        mode,
      );
    }
  });

  it("leaves it out when the view does not set it (the renderer reads that as ambiguous)", () => {
    expect(ColumnConfigSchema.parse({ field: "at" }).datetime_offset).toBeUndefined();
    const view = ViewConfigSchema.parse({ columns: [{ field: "at", render: "datetime" }] });
    expect(view.columns?.[0]?.datetime_offset).toBeUndefined();
  });

  it("refuses another value", () => {
    expect(
      ColumnConfigSchema.safeParse({ field: "at", datetime_offset: "sometimes" }).success,
    ).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "at", datetime_offset: true }).success).toBe(
      false,
    );
  });
});
