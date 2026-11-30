// The quick filters' words and drafts, and the sort sheet's columns (React Native 5/19).
import type { FilterChipConfig } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  appliedChips,
  boundOf,
  chipSummary,
  selectOptions,
  sortableColumns,
  sortSummary,
  withChip,
} from "../../src/data-view/chips";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const yesNo = { yes: "Yes", no: "No" };

describe("chipSummary", () => {
  it("says what the web's chip trigger says", () => {
    expect(chipSummary(undefined, fmt, yesNo)).toBeNull();
    expect(chipSummary({ kind: "select", values: [] }, fmt, yesNo)).toBeNull();
    expect(chipSummary({ kind: "select", values: ["Beograd"] }, fmt, yesNo)).toBe("Beograd");
    expect(
      chipSummary({ kind: "select", values: ["Beograd", "Niš", "Novi Sad"] }, fmt, yesNo),
    ).toBe("Beograd +2");
    expect(chipSummary({ kind: "range", min: 100, max: 2000 }, fmt, yesNo)).toBe("100–2,000");
    expect(chipSummary({ kind: "range", min: 100, max: null }, fmt, yesNo)).toBe("≥ 100");
    expect(chipSummary({ kind: "range", min: null, max: 5 }, fmt, yesNo)).toBe("≤ 5");
    expect(chipSummary({ kind: "range", min: null, max: null }, fmt, yesNo)).toBeNull();
    expect(chipSummary({ kind: "bool", value: false }, fmt, yesNo)).toBe("No");
    expect(chipSummary({ kind: "bool", value: true }, fmt, yesNo)).toBe("Yes");
  });
});

describe("the chip state", () => {
  const configs: FilterChipConfig[] = [
    { field: "city", kind: "select", options: ["a", "b"] },
    { field: "active", kind: "bool" },
    { field: "employees", kind: "range" },
  ];

  it("appliedChips: the set chips in the view's order, a value of another kind left out", () => {
    const state = {
      employees: { kind: "range", min: 1, max: null },
      city: { kind: "select", values: ["a"] },
      active: { kind: "select", values: ["x"] },
    } as const;
    expect(appliedChips(configs, state as never).map((a) => a.cfg.field)).toEqual([
      "city",
      "employees",
    ]);
  });

  it("withChip sets, replaces and removes (an empty value is no value)", () => {
    const one = withChip({}, "active", { kind: "bool", value: true });
    expect(one).toEqual({ active: { kind: "bool", value: true } });
    expect(withChip(one, "active", null)).toEqual({});
    expect(withChip(one, "city", { kind: "select", values: [] })).toEqual(one);
  });

  it("boundOf reads a typed bound; blank or garbage is no bound", () => {
    expect(boundOf(" 150 ")).toBe(150);
    expect(boundOf("1,5")).toBe(1.5);
    expect(boundOf("")).toBeNull();
    expect(boundOf("abc")).toBeNull();
  });

  it("selectOptions filters by a needle, case-insensitively", () => {
    const cfg: FilterChipConfig = {
      field: "city",
      kind: "select",
      options: ["Beograd", "Niš", "Novi Sad"],
    };
    expect(selectOptions(cfg)).toEqual(["Beograd", "Niš", "Novi Sad"]);
    expect(selectOptions(cfg, "n")).toEqual(["Niš", "Novi Sad"]);
  });
});

describe("the sort sheet", () => {
  const schema = {
    fields: {
      name: { type: "string" },
      meta: { type: "json" },
      employees: { type: "integer" },
      hidden: { type: "string" },
    },
  } as never;
  const columns = [
    { field: "name" },
    { field: "meta" },
    { field: "employees" },
    { field: "gone" },
    { field: "hidden", sortable: false },
  ] as never;

  it("lists the columns a header would sort: in the schema, not json, not sortable: false, taken by the source", () => {
    expect(sortableColumns(columns, schema, null).map((c) => c.field)).toEqual([
      "name",
      "employees",
    ]);
    expect(sortableColumns(columns, schema, new Set(["employees"])).map((c) => c.field)).toEqual([
      "employees",
    ]);
    expect(sortableColumns(columns, undefined, null)).toEqual([]);
  });

  it("sortSummary: the first key and its arrow, +n for the rest", () => {
    const label = (f: string) => f.toUpperCase();
    expect(sortSummary([], label)).toBeNull();
    expect(sortSummary([{ field: "name" }], label)).toBe("NAME ↑");
    expect(
      sortSummary(
        [
          { field: "name", dir: "desc" },
          { field: "city", dir: "asc" },
        ],
        label,
      ),
    ).toBe("NAME ↓ +1");
  });
});
