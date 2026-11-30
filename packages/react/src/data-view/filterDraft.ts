// The filter builder's draft: the `FilterNode` tree of @jsudc/core as groups and conditions a
// panel can edit, and back. A group is a pair of parentheses with ONE connective for all its
// members (`and` = all, `or` = any) and a match / do-not-match switch; the root is a group too.
// A condition holds its inputs as the user typed them; `draftToTree` turns the draft into the
// normal form of `normalizeFilter`, leaving unfinished conditions out.

import {
  type Condition,
  type FilterableField,
  type FilterNode,
  type FilterOp,
  type FilterTextField,
  isCondition,
  NEGATABLE_OPS,
  normalizeFilter,
  type SchemaDoc,
} from "@jsudc/core";

/** Ops that take no value: the builder hides the value input for them. */
export const NULLARY_OPS: readonly FilterOp[] = ["is_null", "is_not_null"];
export const LIST_OPS: readonly FilterOp[] = ["in", "not_in"];
const CI_OPS: readonly FilterOp[] = ["contains", "starts_with", "ends_with"];

export type Connective = "and" | "or";

/** One builder row while it is being edited: values are input strings. */
export interface DraftRow {
  field: string;
  op: FilterOp;
  value: string;
  value2: string;
}

export interface DraftCondition extends DraftRow {
  kind: "cond";
  id: string;
  /** "does not contain": the condition is sent as `{ not: … }` (only for `NEGATABLE_OPS`). */
  neg: boolean;
  /** The chosen options of a select / lookup field (`in` / `not_in`), as their raw values. */
  values: unknown[];
  /**
   * `case_insensitive` as the condition had it: `null` when it had none (and so sends
   * none), `undefined` for a row made here (text ops on a text field send `true`).
   */
  ci?: boolean | null | undefined;
}

export interface DraftGroup {
  kind: "group";
  id: string;
  mode: Connective;
  not: boolean;
  children: DraftNode[];
}

export type DraftNode = DraftCondition | DraftGroup;

let seq = 0;
const nextId = () => `n${++seq}`;

/** A select or lookup field: its values are chosen from a list, not typed. */
export const isChoice = (f: FilterableField | undefined): boolean =>
  f?.widget === "select" || f?.widget === "lookup";

export const other = (m: Connective): Connective => (m === "and" ? "or" : "and");

// ---- the operators a row offers ------------------------------------------------------------

export interface OpChoice {
  /** The select's value: the op, `!op` when negated. */
  key: string;
  op: FilterOp;
  neg: boolean;
}

export const opKey = (op: FilterOp, neg: boolean) => (neg ? `!${op}` : op);

/**
 * What a row's operator select lists for a field: the field's ops, the default first, each
 * of `contains`, `starts with`, `ends with` and `between` followed by its negation. A select
 * or lookup field lists `in` / `not_in` (a multi-select) instead of `eq` / `neq`.
 */
export function opChoices(f: FilterableField | undefined): OpChoice[] {
  if (!f) return [];
  const choice = isChoice(f);
  const skip = (op: FilterOp) =>
    choice && ((op === "eq" && f.ops.includes("in")) || (op === "neq" && f.ops.includes("not_in")));
  const first = skip(f.default_op) ? (f.ops.includes("in") ? "in" : undefined) : f.default_op;
  const ordered = [...(first ? [first] : []), ...f.ops.filter((op) => op !== first)];
  const out: OpChoice[] = [];
  for (const op of ordered) {
    if (skip(op)) continue;
    out.push({ key: op, op, neg: false });
    if (NEGATABLE_OPS.includes(op)) out.push({ key: `!${op}`, op, neg: true });
  }
  return out;
}

/** The op a new row of this field starts with. */
function startOp(f: FilterableField | undefined): FilterOp {
  return opChoices(f)[0]?.op ?? f?.default_op ?? "eq";
}

// ---- conditions ----------------------------------------------------------------------------

function toInput(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

export function conditionToDraft(c: Condition): DraftRow {
  if (c.op === "between" && Array.isArray(c.value)) {
    return { field: c.field, op: c.op, value: toInput(c.value[0]), value2: toInput(c.value[1]) };
  }
  if (Array.isArray(c.value)) {
    return { field: c.field, op: c.op, value: c.value.map(toInput).join(", "), value2: "" };
  }
  return { field: c.field, op: c.op, value: toInput(c.value), value2: "" };
}

function coerce(raw: string, widget: string): unknown {
  const s = raw.trim();
  if (widget === "number") return s === "" || !Number.isFinite(Number(s)) ? undefined : Number(s);
  if (widget === "bool") return s === "true" ? true : s === "false" ? false : undefined;
  return s === "" ? undefined : s;
}

/** A finished condition, or `null` while the row still lacks a value. */
export function draftToCondition(
  row: DraftRow & { values?: unknown[]; ci?: boolean | null | undefined },
  fields: readonly FilterableField[],
): Condition | null {
  const f = fields.find((x) => x.field === row.field);
  if (!f?.ops.includes(row.op)) return null;
  if (NULLARY_OPS.includes(row.op)) return { field: row.field, op: row.op };
  if (row.op === "between") {
    const lo = coerce(row.value, f.widget);
    const hi = coerce(row.value2, f.widget);
    return lo === undefined || hi === undefined
      ? null
      : { field: row.field, op: "between", value: [lo, hi] };
  }
  if (LIST_OPS.includes(row.op)) {
    const items =
      isChoice(f) && row.values
        ? [...row.values]
        : row.value
            .split(",")
            .map((s) => coerce(s, f.widget))
            .filter((v) => v !== undefined);
    return items.length ? { field: row.field, op: row.op, value: items } : null;
  }
  const v = coerce(row.value, f.widget);
  if (v === undefined) return null;
  const ci =
    row.ci === undefined ? f.widget === "text" && CI_OPS.includes(row.op) : row.ci === true;
  return { field: row.field, op: row.op, value: v, ...(ci ? { case_insensitive: true } : {}) };
}

/** A draft row's node: its condition, `{ not: … }` around it when negated; `null` unfinished. */
export function draftConditionNode(
  d: DraftCondition,
  fields: readonly FilterableField[],
): FilterNode | null {
  const c = draftToCondition(d, fields);
  if (!c) return null;
  return d.neg && NEGATABLE_OPS.includes(c.op) ? { not: c } : c;
}

export function blankCondition(fields: readonly FilterableField[], field?: string): DraftCondition {
  const f = (field && fields.find((x) => x.field === field)) || fields[0];
  return {
    kind: "cond",
    id: nextId(),
    field: f?.field ?? "",
    op: startOp(f),
    neg: false,
    value: "",
    value2: "",
    values: [],
  };
}

/** The row after its field changed: that field's first op, the inputs emptied. */
export function withField(
  d: DraftCondition,
  field: string,
  fields: readonly FilterableField[],
): DraftCondition {
  const f = fields.find((x) => x.field === field);
  return {
    ...d,
    field,
    op: startOp(f),
    neg: false,
    value: "",
    value2: "",
    values: [],
    ci: undefined,
  };
}

/** The row after its operator changed: list values kept between `in` and `not_in`. */
export function withOp(d: DraftCondition, key: string): DraftCondition {
  const neg = key.startsWith("!");
  const op = (neg ? key.slice(1) : key) as FilterOp;
  const keepList = LIST_OPS.includes(op) && LIST_OPS.includes(d.op);
  return {
    ...d,
    op,
    neg,
    ci: undefined,
    ...(keepList ? {} : { values: [] }),
    ...(op === "between" || d.op !== "between" ? {} : { value2: "" }),
  };
}

function conditionDraft(
  c: Condition,
  neg: boolean,
  fields: readonly FilterableField[],
): DraftCondition {
  const f = fields.find((x) => x.field === c.field);
  let op = c.op;
  let values: unknown[] = [];
  if (isChoice(f)) {
    if (op === "eq" && f?.ops.includes("in")) op = "in";
    if (op === "neq" && f?.ops.includes("not_in")) op = "not_in";
    if (LIST_OPS.includes(op)) {
      values = Array.isArray(c.value) ? [...c.value] : c.value === undefined ? [] : [c.value];
    }
  }
  const row = conditionToDraft({ ...c, op });
  return {
    kind: "cond",
    id: nextId(),
    ...row,
    neg,
    values,
    ci: c.case_insensitive ?? null,
  };
}

// ---- tree <-> draft ------------------------------------------------------------------------

function group(mode: Connective, not: boolean, children: DraftNode[]): DraftGroup {
  return { kind: "group", id: nextId(), mode, not, children };
}

function nodeToDraft(n: FilterNode, fields: readonly FilterableField[]): DraftNode {
  if (isCondition(n)) return conditionDraft(n, false, fields);
  if ("not" in n) {
    const k = n.not;
    if (isCondition(k)) {
      const f = fields.find((x) => x.field === k.field);
      if (NEGATABLE_OPS.includes(k.op) && f?.ops.includes(k.op)) {
        return conditionDraft(k, true, fields);
      }
      return group("and", true, [conditionDraft(k, false, fields)]);
    }
    if ("and" in k)
      return group(
        "and",
        true,
        k.and.map((x) => nodeToDraft(x, fields)),
      );
    if ("or" in k)
      return group(
        "or",
        true,
        k.or.map((x) => nodeToDraft(x, fields)),
      );
    return group("and", true, [nodeToDraft(k, fields)]);
  }
  if ("and" in n)
    return group(
      "and",
      false,
      n.and.map((x) => nodeToDraft(x, fields)),
    );
  return group(
    "or",
    false,
    n.or.map((x) => nodeToDraft(x, fields)),
  );
}

/**
 * Any valid tree as the builder's root group: an `and` / `or` is the root, `not` around one is
 * the negated root, anything else is the one member of an `and` root.
 */
export function treeToDraft(
  tree: FilterNode | null | undefined,
  fields: readonly FilterableField[],
): DraftGroup {
  if (!tree) return group("and", false, []);
  if (!isCondition(tree)) {
    if ("and" in tree || "or" in tree) return nodeToDraft(tree, fields) as DraftGroup;
    const k = tree.not;
    if (!isCondition(k) && ("and" in k || "or" in k))
      return nodeToDraft(tree, fields) as DraftGroup;
  }
  return group("and", false, [nodeToDraft(tree, fields)]);
}

function rawTree(n: DraftNode, fields: readonly FilterableField[]): FilterNode | null {
  if (n.kind === "cond") return draftConditionNode(n, fields);
  const kids = n.children.map((k) => rawTree(k, fields)).filter((k): k is FilterNode => k !== null);
  if (kids.length === 0) return null;
  const g: FilterNode = n.mode === "and" ? { and: kids } : { or: kids };
  return n.not ? { not: g } : g;
}

/** The tree Apply sends: the draft in normal form, unfinished conditions left out. */
export function draftToTree(
  root: DraftGroup,
  fields: readonly FilterableField[],
): FilterNode | null {
  return normalizeFilter(rawTree(root, fields));
}

/** How many conditions of the draft are not finished (and are left out). */
export function unfinishedCount(n: DraftNode, fields: readonly FilterableField[]): number {
  if (n.kind === "cond") return draftConditionNode(n, fields) ? 0 : 1;
  return n.children.reduce((s, k) => s + unfinishedCount(k, fields), 0);
}

// ---- edits ---------------------------------------------------------------------------------

function replaceIn(
  g: DraftGroup,
  id: string,
  fn: (n: DraftNode) => DraftNode | DraftNode[],
): DraftGroup {
  return {
    ...g,
    children: g.children.flatMap((k) => {
      if (k.id === id) {
        const out = fn(k);
        return Array.isArray(out) ? out : [out];
      }
      return k.kind === "group" ? [replaceIn(k, id, fn)] : [k];
    }),
  };
}

/** The draft with node `id` replaced by what `fn` gives (several nodes, or none). */
export function replaceNode(
  root: DraftGroup,
  id: string,
  fn: (n: DraftNode) => DraftNode | DraftNode[],
): DraftGroup {
  if (root.id === id) {
    const out = fn(root);
    return Array.isArray(out) || out.kind !== "group" ? root : out;
  }
  return replaceIn(root, id, fn);
}

export const removeNode = (root: DraftGroup, id: string) => replaceNode(root, id, () => []);

/** The members of a group move up one level, in its place. */
export const ungroup = (root: DraftGroup, id: string) =>
  replaceNode(root, id, (n) => (n.kind === "group" ? n.children : n));

/** The condition in parentheses: a group of the other connective, with an empty condition beside it. */
export function wrapInGroup(
  root: DraftGroup,
  id: string,
  fields: readonly FilterableField[],
): DraftGroup {
  const parent = findParent(root, id);
  const mode = other(parent?.mode ?? "and");
  return replaceNode(root, id, (n) =>
    group(mode, false, [n, blankCondition(fields, n.kind === "cond" ? n.field : undefined)]),
  );
}

export function addCondition(
  root: DraftGroup,
  groupId: string,
  fields: readonly FilterableField[],
): DraftGroup {
  return replaceNode(root, groupId, (g) =>
    g.kind === "group" ? { ...g, children: [...g.children, blankCondition(fields)] } : g,
  );
}

/** A new group at the end of a group: the other connective, one empty condition in it. */
export function addGroup(
  root: DraftGroup,
  groupId: string,
  fields: readonly FilterableField[],
): DraftGroup {
  return replaceNode(root, groupId, (g) =>
    g.kind === "group"
      ? { ...g, children: [...g.children, group(other(g.mode), false, [blankCondition(fields)])] }
      : g,
  );
}

export function findParent(root: DraftGroup, id: string): DraftGroup | null {
  for (const k of root.children) {
    if (k.id === id) return root;
    if (k.kind === "group") {
      const hit = findParent(k, id);
      if (hit) return hit;
    }
  }
  return null;
}

export function findNode(root: DraftGroup, id: string): DraftNode | null {
  if (root.id === id) return root;
  for (const k of root.children) {
    if (k.id === id) return k;
    if (k.kind === "group") {
      const hit = findNode(k, id);
      if (hit) return hit;
    }
  }
  return null;
}

// ---- names and text ------------------------------------------------------------------------

/** "is_starred" → "Is starred": a field's name when its label has no letter in it. */
export function humanize(id: string): string {
  const s = id.replace(/[_-]+/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : id;
}

/**
 * A field's name in the builder: `FilterableField.label` when the host gives one, else the
 * schema's label (`fieldLabel`); never an icon alone ("★" becomes "★ Is starred").
 */
export function fieldName(
  field: string,
  fields: readonly FilterableField[],
  fieldLabel: (field: string) => string,
): string {
  const f = fields.find((x) => x.field === field);
  const label = (f?.label ?? fieldLabel(field)).trim();
  if (/[\p{L}\p{N}]/u.test(label)) return label;
  return label ? `${label} ${humanize(field)}` : humanize(field);
}

/** The fields as the text mode knows them: ids, one-word labels, an enum's options. */
export function textFields(
  fields: readonly FilterableField[],
  schema: Pick<SchemaDoc, "fields"> | undefined,
  name: (field: string) => string,
): FilterTextField[] {
  return fields.map((f) => {
    const values = schema?.fields[f.field]?.values;
    return {
      field: f.field,
      ops: f.ops,
      widget: f.widget,
      label: name(f.field),
      ...(f.widget === "select" && values?.length ? { options: values } : {}),
    };
  });
}
