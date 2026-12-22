import { describe, expect, it } from "vitest";
import {
  COLUMN_ORDER_DEFAULTS,
  ColumnOrderConfigSchema,
  resolveColumnOrder,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.column_order", () => {
  it("is absent from a view that does not set it, and resolves to off", () => {
    const v = ViewConfigSchema.parse({});
    expect(v).not.toHaveProperty("column_order");
    expect(resolveColumnOrder(v)).toEqual({ enabled: false, persist: "local" });
    expect(resolveColumnOrder(v)).toEqual(COLUMN_ORDER_DEFAULTS);
  });

  it("fills the keys a partial block leaves out", () => {
    expect(ViewConfigSchema.parse({ column_order: { enabled: true } }).column_order).toEqual({
      enabled: true,
      persist: "local",
    });
    expect(ViewConfigSchema.parse({ column_order: { persist: "none" } }).column_order).toEqual({
      enabled: false,
      persist: "none",
    });
  });

  it("takes a boolean as { enabled }", () => {
    expect(ColumnOrderConfigSchema.parse(true)).toEqual({ enabled: true, persist: "local" });
    expect(resolveColumnOrder({ column_order: true })).toEqual({ enabled: true, persist: "local" });
    expect(resolveColumnOrder({ column_order: { enabled: true, persist: "none" } })).toEqual({
      enabled: true,
      persist: "none",
    });
  });

  it("refuses bad values", () => {
    const ok = (column_order: unknown) => ViewConfigSchema.safeParse({ column_order }).success;
    expect(ok("yes")).toBe(false);
    expect(ok(["a", "b"])).toBe(false);
    expect(ok({ enabled: "no" })).toBe(false);
    expect(ok({ persist: "server" })).toBe(false);
    expect(ok({ enabled: true, persist: "local" })).toBe(true);
  });
});
