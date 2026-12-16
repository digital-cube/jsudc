// What a header click does to the sort (J6): `sort_cycle`.
import { describe, expect, it } from "vitest";
import {
  SORT_CYCLE_DEFAULT,
  SORT_CYCLE_MODES,
  SortCycleSchema,
  ViewConfigSchema,
} from "../src/index.js";

describe("view.sort_cycle", () => {
  it("stays absent from a view that does not set it; the default is today's cycle", () => {
    const v = ViewConfigSchema.parse({});
    expect("sort_cycle" in v).toBe(false);
    expect(SORT_CYCLE_DEFAULT).toBe("cycle");
  });

  it("parses both modes and refuses anything else", () => {
    expect(SORT_CYCLE_MODES).toEqual(["cycle", "toggle"]);
    for (const mode of SORT_CYCLE_MODES) {
      expect(ViewConfigSchema.parse({ sort_cycle: mode }).sort_cycle).toBe(mode);
    }
    expect(SortCycleSchema.safeParse("flip").success).toBe(false);
    expect(ViewConfigSchema.safeParse({ sort_cycle: "flip" }).success).toBe(false);
  });
});
