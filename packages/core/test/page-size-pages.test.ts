// N6: `page_size_pages`, the rows on a page in `pages` mode.
import { describe, expect, it } from "vitest";
import { ViewConfigSchema } from "../src/index.js";

describe("view.page_size_pages", () => {
  it("stays absent when the view does not set it, and page_size_default keeps its 50", () => {
    const v = ViewConfigSchema.parse({});
    expect(v.page_size_pages).toBeUndefined();
    expect("page_size_pages" in v).toBe(false);
    expect(v.page_size_default).toBe(50);
  });

  it("takes a whole number of rows from 1 to 1000", () => {
    for (const n of [1, 10, 25, 1000]) {
      const v = ViewConfigSchema.parse({ page_size_pages: n });
      expect(v.page_size_pages).toBe(n);
      expect(v.page_size_default).toBe(50);
    }
  });

  it("refuses 0, 1001, a float and a non-number", () => {
    const ok = (page_size_pages: unknown) =>
      ViewConfigSchema.safeParse({ page_size_pages }).success;
    expect(ok(0)).toBe(false);
    expect(ok(-1)).toBe(false);
    expect(ok(1001)).toBe(false);
    expect(ok(10.5)).toBe(false);
    expect(ok("10")).toBe(false);
    expect(ok(null)).toBe(false);
  });
});
