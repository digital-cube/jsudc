import { describe, expect, it } from "vitest";
import {
  COLUMN_VISIBILITY_DEFAULTS,
  ColumnConfigSchema,
  ColumnVisibilityConfigSchema,
  resolveColumnVisibility,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.column_visibility", () => {
  it("is absent from a view that does not set it, and resolves to off", () => {
    const v = ViewConfigSchema.parse({});
    expect(v.column_visibility).toBeUndefined();
    expect(resolveColumnVisibility(v)).toEqual({ enabled: false, persist: "local" });
    expect(resolveColumnVisibility(v)).toEqual(COLUMN_VISIBILITY_DEFAULTS);
  });

  it("fills the keys a partial block leaves out", () => {
    expect(
      ViewConfigSchema.parse({ column_visibility: { enabled: true } }).column_visibility,
    ).toEqual({ enabled: true, persist: "local" });
    expect(
      ViewConfigSchema.parse({ column_visibility: { persist: "none" } }).column_visibility,
    ).toEqual({ enabled: false, persist: "none" });
  });

  it("takes a boolean as { enabled }", () => {
    expect(ColumnVisibilityConfigSchema.parse(true)).toEqual({ enabled: true, persist: "local" });
    expect(resolveColumnVisibility({ column_visibility: false })).toEqual({
      enabled: false,
      persist: "local",
    });
    expect(
      resolveColumnVisibility({ column_visibility: { enabled: true, persist: "none" } }),
    ).toEqual({
      enabled: true,
      persist: "none",
    });
  });

  it("refuses bad values", () => {
    const ok = (column_visibility: unknown) =>
      ViewConfigSchema.safeParse({ column_visibility }).success;
    expect(ok("yes")).toBe(false);
    expect(ok({ enabled: "no" })).toBe(false);
    expect(ok({ persist: "server" })).toBe(false);
    expect(ok({ enabled: true, persist: "local" })).toBe(true);
  });
});

describe("column hideable / hidden_by_default", () => {
  it("parses a column without them exactly as before", () => {
    expect(ColumnConfigSchema.parse({ field: "key", width: 90 })).toEqual({
      field: "key",
      width: 90,
    });
  });

  it("keeps them when set", () => {
    expect(ColumnConfigSchema.parse({ field: "key", hideable: false })).toEqual({
      field: "key",
      hideable: false,
    });
    expect(ColumnConfigSchema.parse({ field: "note", hidden_by_default: true })).toEqual({
      field: "note",
      hidden_by_default: true,
    });
  });

  it("refuses a column that cannot be hidden but starts hidden, and bad types", () => {
    const r = ColumnConfigSchema.safeParse({
      field: "key",
      hideable: false,
      hidden_by_default: true,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["hidden_by_default"]);
    expect(ColumnConfigSchema.safeParse({ field: "key", hideable: "no" }).success).toBe(false);
    expect(ColumnConfigSchema.safeParse({ field: "key", hidden_by_default: 1 }).success).toBe(
      false,
    );
  });
});
