// React Native 2/19: the words of a filter draft as data, from the headless entry.
import {
  type FieldType,
  type FilterableField,
  type FilterNode,
  filterableForType,
  type SchemaDoc,
} from "@jsudc/core";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  type FilterWords,
  filterWordsText,
  filterWordTokens,
  opLabel,
  saysSomething,
  treeToDraft,
  useFilterMatchCount,
} from "../src/headless";

const field = (name: string, type: FieldType): FilterableField => ({
  field: name,
  type,
  ...filterableForType(type),
  ops: [...filterableForType(type).ops],
});

const FIELDS: FilterableField[] = [
  field("subject", "string"),
  field("is_starred", "bool"),
  field("label", "enum"),
  field("size_kb", "integer"),
  field("date", "date"),
  field("owner", "lookup"),
];

const SCHEMA = {
  fields: {
    owner: { type: "lookup", lookup: { collection: "people", label_field: "name" } },
  },
} as unknown as Pick<SchemaDoc, "fields">;

/** A translator that answers the term itself, so the tests read the model, not a language. */
const t = (_section: string, term: string, vars?: Record<string, string | number>) =>
  vars ? `${term}(${Object.values(vars).join(",")})` : term;

const words: FilterWords = { fields: FIELDS, name: (f) => f.toUpperCase(), schema: SCHEMA };

const sentence = (tree: FilterNode | null, top = true, all = false) => {
  const draft = treeToDraft(tree, FIELDS);
  return filterWordTokens(draft, { words, t, intlLocale: "en-US", top, all });
};

describe("filterWordTokens", () => {
  it("a condition: field, operator and value, each tied to the condition and the root group", () => {
    const draft = treeToDraft({ field: "subject", op: "contains", value: "inv" }, FIELDS);
    const toks = filterWordTokens(draft, { words, t, intlLocale: "en-US", top: true });
    expect(toks.map((x) => [x.kind, x.text, x.space])).toEqual([
      ["field", "SUBJECT", false],
      ["operator", "OP_contains", true],
      ["value", "“inv”", true],
    ]);
    const cond = draft.children[0];
    expect(toks.every((x) => x.condition === cond?.id)).toBe(true);
    expect(toks.every((x) => x.group === draft.id)).toBe(true);
    expect(toks[0]?.groups).toEqual([draft.id]);
  });

  it("members joined by the group's connective; a nested group of several in parentheses", () => {
    const toks = sentence({
      and: [
        { field: "is_starred", op: "eq", value: true },
        {
          or: [
            { field: "size_kb", op: "gt", value: 1200 },
            { field: "label", op: "in", value: ["work", "home"] },
          ],
        },
      ],
    });
    expect(filterWordsText(toks)).toBe(
      "IS_STARRED OP_BOOL_IS YES AND (SIZE_KB OP_gt 1,200 OR LABEL OP_in work, home)",
    );
    const kinds = toks.map((x) => x.kind);
    expect(kinds).toEqual([
      "field",
      "operator",
      "value",
      "connective",
      "paren",
      "field",
      "operator",
      "value",
      "connective",
      "field",
      "operator",
      "value",
      "paren",
    ]);
    const and = toks[3];
    const or = toks[8];
    expect(and).toMatchObject({ keyword: "and", text: "AND" });
    expect(or).toMatchObject({ keyword: "or", text: "OR" });
    // The OR, the parentheses and the inner conditions belong to the inner group.
    const inner = toks[4]?.group;
    expect(inner).not.toBe(and?.group);
    expect(or?.group).toBe(inner);
    expect(toks[12]).toMatchObject({ kind: "paren", paren: ")", group: inner, space: false });
    expect(toks[5]).toMatchObject({ space: false, groups: [and?.group, inner] });
  });

  it("a negated group: NOT before its parentheses; a negated condition's operator", () => {
    const toks = sentence({
      not: {
        or: [
          { field: "subject", op: "contains", value: "spam" },
          { field: "is_starred", op: "eq", value: false },
        ],
      },
    });
    expect(filterWordsText(toks)).toBe(
      "NOT (SUBJECT OP_contains “spam” OR IS_STARRED OP_BOOL_IS NO)",
    );
    expect(toks[0]).toMatchObject({ kind: "not", keyword: "not", space: false });
    expect(toks[1]).toMatchObject({ kind: "paren", paren: "(", space: true });
    const neg = sentence({ not: { field: "subject", op: "contains", value: "x" } });
    expect(neg[1]?.text).toBe(opLabel(t, "contains", true, "text"));
    expect(neg[1]?.text).toBe("OP_NOT_contains");
  });

  it("dates, between and nullary operators", () => {
    expect(filterWordsText(sentence({ field: "date", op: "lt", value: "2026-01-01" }))).toBe(
      "DATE OP_DATE_lt 2026-01-01",
    );
    expect(filterWordsText(sentence({ field: "size_kb", op: "between", value: [10, 2000] }))).toBe(
      "SIZE_KB OP_between 10 AND 2,000",
    );
    const nullary = sentence({ field: "subject", op: "is_null" });
    expect(nullary.map((x) => x.kind)).toEqual(["field", "operator"]);
  });

  it("a lookup value carries its keys, for the platform to show by label", () => {
    const toks = sentence({ field: "owner", op: "in", value: ["p1", "p2"] });
    const value = toks.find((x) => x.kind === "value");
    expect(value?.lookup?.keys).toEqual(["p1", "p2"]);
    expect(value?.lookup?.def).toBe(SCHEMA.fields.owner);
    expect(value?.text).toBe("p1, p2");
  });

  it("unfinished conditions say nothing, unless `all`; an empty draft has no tokens", () => {
    const draft = treeToDraft({ field: "subject", op: "contains", value: "a" }, FIELDS);
    const unfinished = { ...draft.children[0], id: "u", value: "" } as (typeof draft.children)[0];
    const withBlank = { ...draft, children: [...draft.children, unfinished] };
    expect(saysSomething(withBlank, words)).toBe(true);
    expect(saysSomething({ ...draft, children: [unfinished] }, words)).toBe(false);
    const opts = { words, t, intlLocale: "en-US", top: true };
    expect(filterWordsText(filterWordTokens(withBlank, opts))).toBe("SUBJECT OP_contains “a”");
    expect(filterWordsText(filterWordTokens(withBlank, { ...opts, all: true }))).toBe(
      "SUBJECT OP_contains “a” AND SUBJECT OP_contains “”",
    );
    expect(filterWordTokens(treeToDraft(null, FIELDS), opts)).toEqual([]);
  });

  it("a member worded alone (a pill) is in no group", () => {
    const draft = treeToDraft(
      {
        and: [
          { field: "subject", op: "contains", value: "a" },
          { field: "size_kb", op: "gt", value: 5 },
        ],
      },
      FIELDS,
    );
    const pill = draft.children[1];
    if (!pill) throw new Error("no member");
    const toks = filterWordTokens(pill, { words, t, intlLocale: "en-US", top: false, all: true });
    expect(filterWordsText(toks)).toBe("SIZE_KB OP_gt 5");
    expect(toks.every((x) => x.group === null && x.groups.length === 0)).toBe(true);
  });
});

describe("useFilterMatchCount", () => {
  it("asks once the draft stays the same, aborts what it replaces, keeps the last answer", async () => {
    vi.useFakeTimers();
    try {
      const asked: { draft: FilterNode | null; signal: AbortSignal }[] = [];
      const countMatches = vi.fn((draft: FilterNode | null, signal: AbortSignal) => {
        asked.push({ draft, signal });
        return Promise.resolve({ count: asked.length, total: 10 });
      });
      const a: FilterNode = { field: "subject", op: "contains", value: "a" };
      const b: FilterNode = { field: "subject", op: "contains", value: "ab" };
      const { result, rerender } = renderHook(
        ({ draft, enabled }: { draft: FilterNode | null; enabled: boolean }) =>
          useFilterMatchCount({ enabled, draft, countMatches }),
        { initialProps: { draft: a, enabled: true } },
      );
      expect(result.current).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(200));
      rerender({ draft: b, enabled: true });
      await act(() => vi.advanceTimersByTimeAsync(349));
      expect(countMatches).not.toHaveBeenCalled();
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(asked.map((x) => x.draft)).toEqual([b]);
      expect(result.current).toEqual({ count: 1, total: 10 });
      // Off: nothing is asked, and the last answer stays.
      rerender({ draft: a, enabled: false });
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(countMatches).toHaveBeenCalledTimes(1);
      expect(result.current).toEqual({ count: 1, total: 10 });
    } finally {
      vi.useRealTimers();
    }
  });
});
