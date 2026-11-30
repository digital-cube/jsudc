import {
  type Condition,
  type FieldType,
  type FilterableField,
  type FilterNode,
  filterableForType,
  formatFilterText,
  normalizeFilter,
  parseFilterText,
} from "@jsudc/core";
import { describe, expect, it } from "vitest";
import {
  addCondition,
  addGroup,
  blankCondition,
  type DraftCondition,
  type DraftGroup,
  draftToTree,
  fieldName,
  opChoices,
  removeNode,
  replaceNode,
  textFields,
  treeToDraft,
  unfinishedCount,
  ungroup,
  withField,
  withOp,
  wrapInGroup,
} from "../src/data-view/filterDraft";

const field = (name: string, type: FieldType, label?: string): FilterableField => ({
  field: name,
  type,
  ...filterableForType(type),
  ops: [...filterableForType(type).ops],
  ...(label ? { label } : {}),
});

const FIELDS: FilterableField[] = [
  field("subject", "string"),
  field("from", "string"),
  field("is_starred", "bool", "★"),
  field("has_attachments", "bool"),
  field("label", "enum"),
  field("size_kb", "integer"),
  field("date", "date"),
  field("owner", "lookup"),
];

const ci = (f: string, op: Condition["op"], value: unknown): Condition => ({
  field: f,
  op,
  value,
  case_insensitive: true,
});
const c = (f: string, op: Condition["op"], value?: unknown): Condition =>
  value === undefined ? { field: f, op } : { field: f, op, value };

const roundTrip = (t: FilterNode | null) => draftToTree(treeToDraft(t, FIELDS), FIELDS);

describe("tree -> draft -> tree", () => {
  const a = c("has_attachments", "eq", true);
  const b = ci("subject", "contains", "invoice");
  const cc = ci("from", "contains", "bank");
  const d = c("label", "in", ["Work"]);
  const e = c("is_starred", "eq", true);
  const f = c("label", "in", ["Newsletter"]);
  const g = c("date", "lt", "2026-10-01");

  it("opens the ticket's nested tree as groups and gives it back unchanged", () => {
    const tree: FilterNode = {
      and: [a, { or: [b, cc, { and: [d, e] }] }, { not: { or: [f, g] } }],
    };
    const root = treeToDraft(tree, FIELDS);
    expect(root).toMatchObject({ mode: "and", not: false });
    expect(root.children.map((k) => k.kind)).toEqual(["cond", "group", "group"]);
    expect(root.children[1]).toMatchObject({ mode: "or", not: false });
    expect(root.children[2]).toMatchObject({ mode: "or", not: true });
    expect(draftToTree(root, FIELDS)).toEqual(tree);
  });

  it("keeps a flat list as { and: [...] }, one condition included (0.8.0 links)", () => {
    expect(roundTrip({ and: [a, b] })).toEqual({ and: [a, b] });
    expect(roundTrip({ and: [b] })).toEqual({ and: [b] });
    expect(roundTrip(b)).toEqual({ and: [b] });
    expect(roundTrip(null)).toBeNull();
  });

  it("opens { not: contains } as 'does not contain' and sends it back so", () => {
    const tree: FilterNode = { and: [{ not: b }, a] };
    const root = treeToDraft(tree, FIELDS);
    expect(root.children[0]).toMatchObject({ kind: "cond", op: "contains", neg: true });
    expect(draftToTree(root, FIELDS)).toEqual(tree);
  });

  it("opens a not around another op as a negated group, never rewriting it", () => {
    const tree: FilterNode = { and: [{ not: c("size_kb", "gt", 5) }] };
    const root = treeToDraft(tree, FIELDS);
    expect(root.children[0]).toMatchObject({ kind: "group", not: true, mode: "and" });
    expect(draftToTree(root, FIELDS)).toEqual(tree);
  });

  it("opens a negated root as the root's do-not-match", () => {
    const tree: FilterNode = { not: { or: [a, b] } };
    const root = treeToDraft(tree, FIELDS);
    expect(root).toMatchObject({ not: true, mode: "or" });
    expect(draftToTree(root, FIELDS)).toEqual(tree);
  });

  it("keeps case_insensitive as the condition had it", () => {
    const plain = c("subject", "contains", "x");
    expect(roundTrip({ and: [plain] })).toEqual({ and: [plain] });
  });

  it("reads a select or lookup field's eq as in (one value)", () => {
    expect(roundTrip({ and: [c("label", "eq", "Work")] })).toEqual({
      and: [c("label", "in", ["Work"])],
    });
    expect(roundTrip({ and: [c("owner", "in", [3, 4])] })).toEqual({
      and: [c("owner", "in", [3, 4])],
    });
  });

  it("is the identity for 300 generated trees (and so is the text form)", () => {
    let s = 7;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)] as T;
    const leaf = (): FilterNode =>
      pick([
        a,
        b,
        cc,
        d,
        e,
        g,
        { not: b },
        { not: c("date", "between", ["2026-01-01", "2026-02-01"]) },
        c("size_kb", "between", [1, 2]),
        c("label", "not_in", ["Bank", "Work"]),
        c("subject", "is_null"),
      ]);
    const gen = (depth: number): FilterNode => {
      const kids = Array.from({ length: 1 + Math.floor(r() * 3) }, () =>
        depth < 4 && r() < 0.4 ? gen(depth + 1) : leaf(),
      );
      const grp: FilterNode = r() < 0.5 ? { and: kids } : { or: kids };
      return r() < 0.25 ? { not: grp } : grp;
    };
    const tf = textFields(
      FIELDS,
      { fields: { label: { type: "enum", values: ["Work", "Bank", "Newsletter"] } } },
      (x) => x,
    );
    for (let i = 0; i < 300; i++) {
      const tree = normalizeFilter(gen(0));
      expect(roundTrip(tree)).toEqual(tree);
      const text = parseFilterText(formatFilterText(tree, tf), tf);
      expect(text.ok && text.tree).toEqual(tree);
    }
  });
});

describe("unfinished conditions", () => {
  it("are counted and left out of the tree", () => {
    let root = treeToDraft({ and: [c("size_kb", "gt", 5)] }, FIELDS);
    root = addCondition(root, root.id, FIELDS);
    root = addGroup(root, root.id, FIELDS);
    expect(unfinishedCount(root, FIELDS)).toBe(2);
    expect(draftToTree(root, FIELDS)).toEqual({ and: [c("size_kb", "gt", 5)] });
  });

  it("a yes/no row starts with neither and is unfinished until one is chosen", () => {
    const row = withField(blankCondition(FIELDS), "is_starred", FIELDS);
    expect(row).toMatchObject({ op: "eq", value: "" });
    const root: DraftGroup = { kind: "group", id: "r", mode: "and", not: false, children: [row] };
    expect(unfinishedCount(root, FIELDS)).toBe(1);
    const done = replaceNode(root, row.id, (n) => ({ ...n, value: "true" }) as DraftCondition);
    expect(draftToTree(done, FIELDS)).toEqual({ and: [c("is_starred", "eq", true)] });
  });
});

describe("edits", () => {
  const start = () =>
    treeToDraft({ and: [ci("subject", "contains", "a"), c("size_kb", "gt", 1)] }, FIELDS);

  it("make a group: the condition in parentheses with the other connective and an empty row", () => {
    const root = start();
    const id = root.children[0]?.id as string;
    const next = wrapInGroup(root, id, FIELDS);
    expect(next.children[0]).toMatchObject({ kind: "group", mode: "or", not: false });
    expect((next.children[0] as DraftGroup).children).toHaveLength(2);
    expect(draftToTree(next, FIELDS)).toEqual(draftToTree(root, FIELDS));
  });

  it("ungroup moves the members up one level; remove drops a node", () => {
    const root = start();
    const wrapped = wrapInGroup(root, root.children[1]?.id as string, FIELDS);
    const g = wrapped.children[1] as DraftGroup;
    const flat = ungroup(wrapped, g.id);
    expect(flat.children).toHaveLength(3);
    expect(removeNode(flat, flat.children[2]?.id as string).children).toHaveLength(2);
  });

  it("does not contain, chosen from the op select, is sent as not", () => {
    const root = start();
    const row = root.children[0] as DraftCondition;
    const next = replaceNode(root, row.id, (n) => withOp(n as DraftCondition, "!contains"));
    expect(draftToTree(next, FIELDS)).toEqual({
      and: [
        { not: { field: "subject", op: "contains", value: "a", case_insensitive: true } },
        c("size_kb", "gt", 1),
      ],
    });
  });
});

describe("what a row offers", () => {
  it("text: the default op first, each negatable op followed by its negation", () => {
    expect(opChoices(FIELDS[0]).map((o) => o.key)).toEqual([
      "contains",
      "!contains",
      "eq",
      "neq",
      "starts_with",
      "!starts_with",
      "ends_with",
      "!ends_with",
      "in",
      "not_in",
      "is_null",
      "is_not_null",
    ]);
  });
  it("enum and lookup: in / not_in instead of eq / neq", () => {
    expect(opChoices(FIELDS[4]).map((o) => o.key)).toEqual([
      "in",
      "not_in",
      "is_null",
      "is_not_null",
    ]);
  });
  it("a number field offers between and is not between", () => {
    expect(opChoices(FIELDS[5]).map((o) => o.key)).toContain("!between");
  });
  it("a field is never named by an icon alone", () => {
    expect(fieldName("is_starred", FIELDS, () => "★")).toBe("★ Is starred");
    expect(fieldName("subject", FIELDS, () => "Subject")).toBe("Subject");
    expect(fieldName("from", FIELDS, () => "")).toBe("From");
  });
});
