// The filter builder's arithmetic on a phone (React Native 8/19): the pills' members, what a ×
// leaves, the Filters chip's count, how far groups step in on a 360 dp screen, and a chip's insert.
import type { FilterNode } from "@jsudc/core";
import { filterTextSuggestions } from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  GROUP_STEP,
  GROUP_TIGHT,
  groupInner,
  groupPadding,
  insertSuggestion,
  MIN_CONTROL_WIDTH,
  negatedRoot,
  rootMemberCount,
  rootMembers,
  withoutRootMember,
} from "../../src/data-view/filter/model";

const a: FilterNode = { field: "a", op: "eq", value: 1 };
const b: FilterNode = { field: "b", op: "eq", value: 2 };
const c: FilterNode = { field: "c", op: "eq", value: 3 };

describe("pills", () => {
  it("one per member of the root group; a negated root is one", () => {
    expect(rootMembers(null)).toEqual([]);
    expect(rootMembers({ and: [a, { or: [b, c] }] })).toEqual([a, { or: [b, c] }]);
    expect(rootMembers({ or: [a, b] })).toEqual([a, b]);
    expect(rootMembers(a)).toEqual([a]);
    expect(rootMemberCount({ and: [a, b, { not: { or: [b, c] } }] })).toBe(3);
    expect(negatedRoot({ not: { or: [a, b] } })).toBe(true);
    expect(negatedRoot({ not: a })).toBe(false);
    expect(rootMemberCount({ not: { or: [a, b] } })).toBe(1);
    expect(rootMemberCount(null)).toBe(0);
  });

  it("× removes that member and keeps the normal form", () => {
    const and = { mode: "and" as const, not: false };
    const or = { mode: "or" as const, not: false };
    expect(withoutRootMember({ and: [a, b, c] }, and, 1)).toEqual({ and: [a, c] });
    expect(withoutRootMember({ or: [a, b] }, or, 0)).toEqual({ and: [b] });
    expect(withoutRootMember({ and: [a] }, and, 0)).toBeNull();
    expect(withoutRootMember({ not: { or: [a, b] } }, { mode: "or", not: true }, 0)).toBeNull();
  });
});

describe("nesting on a narrow screen", () => {
  it("four levels on 360 dp keep a step each and the controls at least MIN_CONTROL_WIDTH", () => {
    let w = 360 - 2 * 12; // the body's padding
    for (let depth = 0; depth <= 4; depth++) {
      expect(groupPadding(w)).toBe(GROUP_STEP);
      w = groupInner(w);
      expect(w).toBeGreaterThanOrEqual(MIN_CONTROL_WIDTH);
    }
  });

  it("past the depth where a step no longer fits, only the border nests", () => {
    const w = MIN_CONTROL_WIDTH + 10;
    expect(groupPadding(w)).toBe(GROUP_TIGHT);
    expect(groupInner(w)).toBe(w - 4 - 2 * GROUP_TIGHT);
    // Each level then costs only the border and the tight padding.
    expect(groupInner(groupInner(w))).toBe(w - 2 * (4 + 2 * GROUP_TIGHT));
  });
});

describe("a suggestion chip", () => {
  const fields = [
    { field: "subject", ops: ["contains", "eq"] as const, widget: "text" },
    { field: "has_attachments", ops: ["eq"] as const, widget: "bool" },
  ].map((f) => ({ ...f, ops: [...f.ops] }));

  it("replaces the word being typed and puts the caret after it and a space", () => {
    const text = "subject contains x and has";
    const sugg = filterTextSuggestions(text, text.length, fields);
    expect(sugg.items[0]).toBe("has_attachments");
    expect(insertSuggestion(text, text.length, sugg, "has_attachments")).toEqual({
      text: "subject contains x and has_attachments ",
      caret: 39,
    });
  });

  it("puts the caret inside quotes and after an opening parenthesis", () => {
    expect(insertSuggestion("subject = ", 10, { from: 10 }, '""')).toEqual({
      text: 'subject = ""',
      caret: 11,
    });
    expect(insertSuggestion("label ", 6, { from: 6 }, "in (")).toEqual({
      text: "label in (",
      caret: 10,
    });
  });
});
