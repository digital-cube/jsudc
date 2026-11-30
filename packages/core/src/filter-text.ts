// A filter as one line of text, and back: the text mode of the filter builder, usable as well
// by a host, a CLI or a test. Pure functions, no React. The grammar (keywords case-insensitive,
// English in every locale so a filter can be shared):
//
//   expr      := and ( "or" and )*
//   and       := unary ( "and" unary )*
//   unary     := "not" unary | "(" expr ")" | condition
//   condition := field                                  -- a yes/no field alone: is_starred
//              | field op value
//              | field ["not"] "between" value "and" value
//              | field ["not"] "in" "(" value ("," value)* ")"
//              | field "is" ["not"] "empty"
//   op        := "=" | "!=" | ">" | ">=" | "<" | "<=" | "~" | "!~"
//              | "is" | "is not" | ["not"] "contains" | ["not"] "starts with" | ["not"] "ends with"
//              | "before" | "after"
//   value     := "text in quotes" | word | number | YYYY-MM-DD | yes | no
//
// `not` binds before `and`, `and` before `or`; parentheses change that. A group is a pair of
// parentheses: `formatFilterText` writes them around every group, and `not ( … )` stays a
// `{ not: … }` around what is inside. A bare `not` in front of a condition takes the operator's
// twin where the field has one (`not label in (A)` is `label not in (A)`), which the core's
// three-valued evaluation keeps equal for NULL; otherwise it is `{ not: <condition> }`.

import { type Condition, type FilterNode, type FilterOp, isCondition } from "./filter.js";

/** What the text needs to know about a field: `FilterableField` fits, plus an enum's options. */
export interface FilterTextField {
  field: string;
  ops: readonly FilterOp[];
  /** `FilterWidget`: text, number, date, bool, select, lookup or none. */
  widget: string;
  label?: string | undefined;
  /** A `select` field's values; a value outside them is refused (matched without case). */
  options?: readonly string[] | undefined;
}

/** The ops a builder offers negated (`does not contain`); sent as `{ not: <condition> }`. */
export const NEGATABLE_OPS: readonly FilterOp[] = [
  "contains",
  "starts_with",
  "ends_with",
  "between",
];

/** Text-like ops on a text field are case-insensitive, as the builder sends them. */
const CI_OPS: readonly FilterOp[] = ["contains", "starts_with", "ends_with"];

const TWIN: Partial<Record<FilterOp, FilterOp>> = {
  eq: "neq",
  neq: "eq",
  in: "not_in",
  not_in: "in",
  is_null: "is_not_null",
  is_not_null: "is_null",
};

// ---- normal form ---------------------------------------------------------------------------

function norm(n: FilterNode): FilterNode | null {
  if (isCondition(n)) return n;
  if ("not" in n) {
    const k = norm(n.not);
    if (!k) return null;
    if (!isCondition(k) && "not" in k) return k.not;
    return { not: k };
  }
  const mode = "and" in n ? "and" : "or";
  const list = "and" in n ? n.and : n.or;
  const kids: FilterNode[] = [];
  for (const m of list) {
    const k = norm(m);
    if (!k) continue;
    const same = isCondition(k) ? undefined : (k as Record<string, FilterNode[] | undefined>)[mode];
    if (same) kids.push(...same);
    else kids.push(k);
  }
  if (kids.length <= 1) return kids[0] ?? null;
  return mode === "and" ? { and: kids } : { or: kids };
}

/**
 * The shape a filter builder sends: an empty group is dropped, a group of one member is that
 * member, a group inside a group of the same connective is flattened, `not (not x)` is `x`.
 * At the top, a lone condition (or a negated one) is `{ and: [it] }`, the shape a flat list
 * of conditions has always had; `null` when nothing is left.
 */
export function normalizeFilter(tree: FilterNode | null | undefined): FilterNode | null {
  const n = tree ? norm(tree) : null;
  if (!n) return null;
  if (isCondition(n) || ("not" in n && isCondition(n.not))) return { and: [n] };
  return n;
}

// ---- errors --------------------------------------------------------------------------------

export type FilterTextErrorCode =
  | "unclosed_quote"
  | "unexpected_char"
  | "expected_field"
  | "unknown_field"
  | "expected_op"
  | "expected_op_after_not"
  | "expected_word"
  | "expected_value"
  | "not_bool"
  | "not_number"
  | "not_date"
  | "not_option"
  | "op_not_allowed"
  | "expected_close"
  | "expected_list_next"
  | "expected_join";

/** What the parser was looking for where it stopped: what may come next at that point. */
export type FilterTextExpect =
  | "field"
  | "op"
  | "op_not"
  | "value"
  | "word"
  | "close"
  | "list_next"
  | "join"
  | "none";

export interface FilterTextError {
  code: FilterTextErrorCode;
  /** The message in English; `code` and `params` let a host translate it. */
  message: string;
  /** Offset of the offending text (the text's length when it ended too early), and its end. */
  pos: number;
  end: number;
  expect: FilterTextExpect;
  /** `found` (the token met), `name`, `field`, `op`, `word`, `value`, `options`. */
  params: Record<string, string>;
}

export type FilterTextResult =
  | { ok: true; tree: FilterNode | null }
  | { ok: false; error: FilterTextError };

const MESSAGES: Record<FilterTextErrorCode, (p: Record<string, string>) => string> = {
  unclosed_quote: () => "The quotes are not closed",
  unexpected_char: (p) => `“${p.found}” is not expected here`,
  expected_field: (p) => `Expected a field${found(p)}`,
  unknown_field: (p) => `“${p.name}” is not a field`,
  expected_op: (p) => `Expected an operator after “${p.field}”${found(p)}`,
  expected_op_after_not: (p) =>
    `Expected “contains”, “in”, “between”, “starts with” or “ends with” after “not”${found(p)}`,
  expected_word: (p) => `Expected “${p.word}”${found(p)}`,
  expected_value: (p) => `Expected a value${found(p)}`,
  not_bool: (p) => `“${p.value}” is not yes or no`,
  not_number: (p) => `“${p.value}” is not a number`,
  not_date: (p) => `“${p.value}” is not a date (YYYY-MM-DD)`,
  not_option: (p) => `“${p.value}” is not one of: ${p.options}`,
  op_not_allowed: (p) => `“${p.op}” does not apply to “${p.field}”`,
  expected_close: (p) => `Expected “and”, “or” or “)”${found(p)}`,
  expected_list_next: (p) => `Expected “,” or “)”${found(p)}`,
  expected_join: (p) => `Expected “and” or “or”${found(p)}`,
};

function found(p: Record<string, string>): string {
  return p.found === undefined ? "" : `, found “${p.found}”`;
}

class TextError extends Error {
  constructor(
    readonly code: FilterTextErrorCode,
    readonly pos: number,
    readonly end: number,
    readonly expect: FilterTextExpect,
    readonly params: Record<string, string>,
    /** The field the expectation is about (its ops, its options). */
    readonly field?: FilterTextField,
    readonly viaIs?: boolean,
  ) {
    super(MESSAGES[code](params));
  }
}

// ---- tokens --------------------------------------------------------------------------------

interface Token {
  t: "str" | "sym" | "word";
  v: string;
  pos: number;
  end: number;
}

const SYMS = [">=", "<=", "!=", "!~", "(", ")", ",", "=", ">", "<", "~"];
const WORD_END = /[\s(),"“”=<>~!]/;
const OPEN_QUOTE = /["“]/;
const CLOSE_QUOTE = /["”]/;

function tokenize(src: string): Token[] {
  const toks: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (OPEN_QUOTE.test(ch)) {
      let j = i + 1;
      let v = "";
      while (j < src.length && !CLOSE_QUOTE.test(src.charAt(j))) {
        if (src[j] === "\\" && j + 1 < src.length) j++;
        v += src[j];
        j++;
      }
      if (j >= src.length) throw new TextError("unclosed_quote", i, src.length, "none", {});
      toks.push({ t: "str", v, pos: i, end: j + 1 });
      i = j + 1;
      continue;
    }
    const sym = SYMS.find((x) => src.startsWith(x, i));
    if (sym) {
      toks.push({ t: "sym", v: sym, pos: i, end: i + sym.length });
      i += sym.length;
      continue;
    }
    let j = i;
    while (j < src.length && !WORD_END.test(src.charAt(j))) j++;
    if (j === i) throw new TextError("unexpected_char", i, i + 1, "none", { found: ch });
    toks.push({ t: "word", v: src.slice(i, j), pos: i, end: j });
    i = j;
  }
  return toks;
}

// ---- fields --------------------------------------------------------------------------------

/** A label usable in text: without leading signs ("★ Starred" → "starred"), one word. */
function labelWord(label: string | undefined): string | null {
  if (!label) return null;
  const w = label.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return /^[\p{L}\p{N}_]+$/u.test(w) ? w.toLowerCase() : null;
}

function fieldIndex(fields: readonly FilterTextField[]) {
  const byId = new Map<string, FilterTextField>();
  const byIdLower = new Map<string, FilterTextField>();
  for (const f of fields) {
    byId.set(f.field, f);
    if (!byIdLower.has(f.field.toLowerCase())) byIdLower.set(f.field.toLowerCase(), f);
  }
  const byLabel = new Map<string, FilterTextField | null>();
  for (const f of fields) {
    const w = labelWord(f.label);
    if (!w) continue;
    byLabel.set(w, byLabel.has(w) && byLabel.get(w) !== f ? null : f);
  }
  return (name: string): FilterTextField | undefined =>
    byId.get(name) ??
    byIdLower.get(name.toLowerCase()) ??
    byLabel.get(name.toLowerCase()) ??
    undefined;
}

// ---- parsing -------------------------------------------------------------------------------

interface ParsedOp {
  op: FilterOp;
  neg: boolean;
  arity: "one" | "two" | "list" | "none" | "bare";
  /** What was written, for "“>” does not apply to …". */
  text: string;
  pos: number;
  end: number;
  viaIs?: boolean;
}

const DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const NUMERIC_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/** A negated node: the operator's twin where the field has one, else `{ not: … }`. */
function negate(n: FilterNode, field: (id: string) => FilterTextField | undefined): FilterNode {
  if (!isCondition(n)) return "not" in n ? n.not : { not: n };
  if (NEGATABLE_OPS.includes(n.op)) return { not: n };
  const f = field(n.field);
  if (f?.widget === "bool" && n.op === "eq" && typeof n.value === "boolean") {
    return { ...n, value: !n.value };
  }
  const twin = TWIN[n.op];
  if (twin && f?.ops.includes(twin)) return { ...n, op: twin };
  return { not: n };
}

class Parser {
  private p = 0;
  private readonly toks: Token[];
  constructor(
    private readonly src: string,
    private readonly field: (name: string) => FilterTextField | undefined,
  ) {
    this.toks = tokenize(src);
  }

  get tokenCount() {
    return this.toks.length;
  }

  private peek(): Token | undefined {
    return this.toks[this.p];
  }
  private isKw(w: string): boolean {
    const t = this.peek();
    return t !== undefined && t.t === "word" && t.v.toLowerCase() === w;
  }
  private isSym(x: string): boolean {
    const t = this.peek();
    return t !== undefined && t.t === "sym" && t.v === x;
  }
  private fail(
    code: FilterTextErrorCode,
    expect: FilterTextExpect,
    params: Record<string, string> = {},
    f?: FilterTextField,
    viaIs?: boolean,
  ): never {
    const t = this.peek();
    const all = t ? { found: t.v, ...params } : params;
    throw new TextError(
      code,
      t ? t.pos : this.src.length,
      t ? t.end : this.src.length,
      expect,
      all,
      f,
      viaIs,
    );
  }

  parseAll(): FilterNode | null {
    if (this.toks.length === 0) return null;
    const e = this.parseOr();
    if (this.p < this.toks.length) this.fail("expected_join", "join");
    return e;
  }

  private parseOr(): FilterNode {
    const kids = [this.parseAnd()];
    while (this.isKw("or")) {
      this.p++;
      kids.push(this.parseAnd());
    }
    return kids.length === 1 ? (kids[0] as FilterNode) : { or: kids };
  }

  private parseAnd(): FilterNode {
    const kids = [this.parseUnary()];
    while (this.isKw("and")) {
      this.p++;
      kids.push(this.parseUnary());
    }
    return kids.length === 1 ? (kids[0] as FilterNode) : { and: kids };
  }

  private parseUnary(): FilterNode {
    if (this.isKw("not")) {
      this.p++;
      if (this.isSym("(")) return { not: this.parseUnary() };
      return negate(this.parseUnary(), this.field);
    }
    if (this.isSym("(")) {
      this.p++;
      const e = this.parseOr();
      if (!this.isSym(")")) this.fail("expected_close", "close");
      this.p++;
      return e;
    }
    return this.parseCond();
  }

  private parseOp(f: FilterTextField): ParsedOp {
    const t = this.peek();
    const span = (
      from: Token,
      op: FilterOp,
      arity: ParsedOp["arity"],
      neg = false,
      viaIs = false,
    ) => {
      const last = this.toks[this.p - 1] ?? from;
      return {
        op,
        neg,
        arity,
        text: this.src.slice(from.pos, last.end),
        pos: from.pos,
        end: last.end,
        ...(viaIs ? { viaIs } : {}),
      };
    };
    const word = (w: string) => {
      if (!this.isKw(w)) this.fail("expected_word", "word", { word: w }, f);
      this.p++;
    };
    if (t?.t === "sym") {
      const SYM_OP: Record<string, FilterOp> = {
        "=": "eq",
        "!=": "neq",
        "~": "contains",
        "!~": "contains",
        ">": "gt",
        ">=": "gte",
        "<": "lt",
        "<=": "lte",
      };
      const op = SYM_OP[t.v];
      if (op) {
        this.p++;
        return span(t, op, "one", t.v === "!~");
      }
    }
    if (t && this.isKw("is")) {
      this.p++;
      if (this.isKw("not")) {
        this.p++;
        if (this.isKw("empty")) {
          this.p++;
          return span(t, "is_not_null", "none");
        }
        return span(t, "neq", "one", false, true);
      }
      if (this.isKw("empty")) {
        this.p++;
        return span(t, "is_null", "none");
      }
      return span(t, "eq", "one", false, true);
    }
    let neg = false;
    if (this.isKw("not")) {
      neg = true;
      this.p++;
    }
    const start = neg ? t : this.peek();
    if (start && this.isKw("contains")) {
      this.p++;
      return span(start, "contains", "one", neg);
    }
    if (start && this.isKw("starts")) {
      this.p++;
      word("with");
      return span(start, "starts_with", "one", neg);
    }
    if (start && this.isKw("ends")) {
      this.p++;
      word("with");
      return span(start, "ends_with", "one", neg);
    }
    if (start && this.isKw("between")) {
      this.p++;
      return span(start, "between", "two", neg);
    }
    if (start && this.isKw("in")) {
      this.p++;
      return span(start, neg ? "not_in" : "in", "list");
    }
    if (!neg && start && this.isKw("before")) {
      this.p++;
      return span(start, "lt", "one");
    }
    if (!neg && start && this.isKw("after")) {
      this.p++;
      return span(start, "gt", "one");
    }
    if (neg) this.fail("expected_op_after_not", "op_not", {}, f);
    if (f.widget === "bool" && (!t || this.isKw("and") || this.isKw("or") || this.isSym(")"))) {
      const prev = this.toks[this.p - 1];
      const at = { text: prev?.v ?? f.field, pos: prev?.pos ?? 0, end: prev?.end ?? 0 };
      return { op: "eq", neg: false, arity: "bare", ...at };
    }
    return this.fail("expected_op", "op", { field: f.field }, f);
  }

  private value(f: FilterTextField, viaIs?: boolean): unknown {
    const t = this.peek();
    if (!t || t.t === "sym") return this.fail("expected_value", "value", {}, f, viaIs);
    this.p++;
    const bad = (code: FilterTextErrorCode, extra: Record<string, string> = {}): never => {
      throw new TextError(code, t.pos, t.end, "none", { value: t.v, ...extra });
    };
    switch (f.widget) {
      case "bool": {
        const w = t.v.toLowerCase();
        if (w === "yes" || w === "true") return true;
        if (w === "no" || w === "false") return false;
        return bad("not_bool");
      }
      case "number": {
        const s = t.v.trim();
        if (!NUMERIC_RE.test(s) || !Number.isFinite(Number(s))) return bad("not_number");
        return Number(s);
      }
      case "date":
        return DATE_RE.test(t.v) ? t.v : bad("not_date");
      case "select": {
        if (!f.options?.length) return t.v;
        const hit = f.options.find((o) => o.toLowerCase() === t.v.toLowerCase());
        return hit ?? bad("not_option", { options: f.options.join(", ") });
      }
      case "lookup":
        return t.t === "word" && NUMERIC_RE.test(t.v) && Number.isFinite(Number(t.v))
          ? Number(t.v)
          : t.v;
      default:
        return t.v;
    }
  }

  private parseCond(): FilterNode {
    const ft = this.peek();
    if (ft?.t !== "word") return this.fail("expected_field", "field");
    const f = this.field(ft.v);
    if (!f) {
      throw new TextError("unknown_field", ft.pos, ft.end, "field", { name: ft.v, found: ft.v });
    }
    this.p++;
    const o = this.parseOp(f);
    const choice = f.widget === "select" || f.widget === "lookup";
    let c: Condition;
    switch (o.arity) {
      case "bare":
        c = { field: f.field, op: "eq", value: true };
        break;
      case "none":
        c = { field: f.field, op: o.op };
        break;
      case "one": {
        const v = this.value(f, o.viaIs);
        if (choice && (o.op === "eq" || o.op === "neq")) {
          const listOp: FilterOp = o.op === "eq" ? "in" : "not_in";
          c = f.ops.includes(listOp)
            ? { field: f.field, op: listOp, value: [v] }
            : { field: f.field, op: o.op, value: v };
        } else if (f.widget === "bool" && o.op === "neq" && !f.ops.includes("neq")) {
          c = { field: f.field, op: "eq", value: !v };
        } else {
          c = { field: f.field, op: o.op, value: v };
        }
        break;
      }
      case "two": {
        const a = this.value(f);
        if (!this.isKw("and")) this.fail("expected_word", "word", { word: "and" }, f);
        this.p++;
        c = { field: f.field, op: "between", value: [a, this.value(f)] };
        break;
      }
      case "list": {
        if (!this.isSym("(")) this.fail("expected_word", "word", { word: "(" }, f);
        this.p++;
        const items: unknown[] = [];
        for (;;) {
          items.push(this.value(f));
          if (this.isSym(",")) {
            this.p++;
            continue;
          }
          if (this.isSym(")")) {
            this.p++;
            break;
          }
          this.fail("expected_list_next", "list_next", {}, f);
        }
        c = { field: f.field, op: o.op, value: items };
        break;
      }
    }
    if (!f.ops.includes(c.op)) {
      throw new TextError("op_not_allowed", o.pos, o.end, "none", { op: o.text, field: f.field });
    }
    if (f.widget === "text" && CI_OPS.includes(c.op)) c.case_insensitive = true;
    return o.neg ? { not: c } : c;
  }
}

/**
 * The filter a text writes, in the shape `normalizeFilter` gives (`null` for an empty text),
 * or where and why it does not read. `fields` are the filterable fields; a field is written by
 * its id, or by its label when that is one word and names one field.
 */
export function parseFilterText(
  text: string,
  fields: readonly FilterTextField[],
): FilterTextResult {
  try {
    const parser = new Parser(text, fieldIndex(fields));
    return { ok: true, tree: normalizeFilter(parser.parseAll()) };
  } catch (e) {
    if (!(e instanceof TextError)) throw e;
    return {
      ok: false,
      error: {
        code: e.code,
        message: e.message,
        pos: e.pos,
        end: Math.max(e.end, e.pos),
        expect: e.expect,
        params: e.params,
      },
    };
  }
}

// ---- formatting ----------------------------------------------------------------------------

const OP_TEXT: Partial<Record<FilterOp, string>> = {
  eq: "=",
  neq: "!=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  contains: "contains",
  starts_with: "starts with",
  ends_with: "ends with",
};

const BARE_RE = /^[\p{L}\p{N}_.:@+-]+$/u;
const KEYWORDS = new Set(["and", "or", "not", "in", "is", "between", "empty"]);

function quote(s: string): string {
  return `"${s.replace(/(["“”\\])/g, "\\$1")}"`;
}

function valueText(v: unknown, widget: string): string {
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "yes" : "no";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  if (widget === "text" || widget === "none") return quote(s);
  const bare = BARE_RE.test(s) && !KEYWORDS.has(s.toLowerCase());
  if (!bare) return quote(s);
  // A lookup key "12" that is a string must not come back as the number 12.
  if (widget === "lookup" && NUMERIC_RE.test(s)) return quote(s);
  return s;
}

function conditionText(c: Condition, f: FilterTextField | undefined, neg: boolean): string {
  const id = c.field;
  const w = f?.widget ?? "text";
  const not = neg ? "not " : "";
  const q = (v: unknown) => valueText(v, w);
  if (w === "bool" && c.op === "eq" && typeof c.value === "boolean" && !neg) {
    return c.value ? id : `not ${id}`;
  }
  if (c.op === "is_null") return `${id} is empty`;
  if (c.op === "is_not_null") return `${id} is not empty`;
  if (c.op === "between") {
    const [a, b] = Array.isArray(c.value) ? c.value : [c.value, c.value];
    return `${id} ${not}between ${q(a)} and ${q(b)}`;
  }
  if (c.op === "in" || c.op === "not_in") {
    const items = Array.isArray(c.value) ? c.value : [c.value];
    return `${id} ${c.op === "not_in" ? "not " : ""}in (${items.map(q).join(", ")})`;
  }
  return `${id} ${not}${OP_TEXT[c.op] ?? c.op} ${q(c.value)}`;
}

/**
 * A filter as text that `parseFilterText` reads back into the same tree (for every tree in
 * the normal form a builder sends). Fields are written by id; every group but the top one
 * is written in parentheses.
 */
export function formatFilterText(
  tree: FilterNode | null | undefined,
  fields: readonly FilterTextField[],
): string {
  if (!tree) return "";
  const byId = new Map(fields.map((f) => [f.field, f]));
  const fmt = (n: FilterNode, top: boolean): string => {
    if (isCondition(n)) return conditionText(n, byId.get(n.field), false);
    if ("not" in n) {
      const k = n.not;
      if (isCondition(k) && NEGATABLE_OPS.includes(k.op)) {
        return conditionText(k, byId.get(k.field), true);
      }
      return `not (${fmt(k, true)})`;
    }
    const mode = "and" in n ? "and" : "or";
    const list = "and" in n ? n.and : n.or;
    const joined = list.map((k) => fmt(k, false)).join(` ${mode} `);
    return top ? joined : `(${joined})`;
  };
  return fmt(tree, true);
}

// ---- what may come next --------------------------------------------------------------------

export interface FilterTextSuggestions {
  /** The partial word before the caret the items are narrowed by. */
  prefix: string;
  /** Where that word starts: an item replaces the text from here to the caret. */
  from: number;
  /** The tokens valid at the caret, the likeliest first. */
  items: string[];
}

function opItems(f: FilterTextField): string[] {
  const out: string[] = [];
  const choice = f.widget === "select" || f.widget === "lookup";
  for (const op of f.ops) {
    switch (op) {
      case "eq":
        if (f.widget === "bool") out.push("= yes", "= no");
        else if (!choice) out.push("=");
        break;
      case "neq":
        if (!choice && f.widget !== "bool") out.push("!=");
        break;
      case "contains":
      case "starts_with":
      case "ends_with":
      case "between":
        out.push(OP_TEXT[op] ?? op, `not ${OP_TEXT[op] ?? op}`);
        break;
      case "in":
        out.push("in (");
        break;
      case "not_in":
        out.push("not in (");
        break;
      case "is_null":
        out.push("is empty");
        break;
      case "is_not_null":
        out.push("is not empty");
        break;
      case "lt":
        out.push("<", ...(f.widget === "date" ? ["before"] : []));
        break;
      case "gt":
        out.push(">", ...(f.widget === "date" ? ["after"] : []));
        break;
      default:
        out.push(OP_TEXT[op] ?? op);
    }
  }
  return out;
}

function opNotItems(f: FilterTextField): string[] {
  const out: string[] = [];
  for (const op of f.ops) {
    if (NEGATABLE_OPS.includes(op)) out.push(OP_TEXT[op] ?? op);
    if (op === "in") out.push("in (");
  }
  return out;
}

/**
 * The tokens that may come at `caret`: fields at the start of a condition, that field's
 * operators after it, its options (or yes / no) where a value goes, `and` / `or` / `)` after a
 * condition, narrowed by the word being typed.
 */
export function filterTextSuggestions(
  text: string,
  caret: number,
  fields: readonly FilterTextField[],
): FilterTextSuggestions {
  const before = text.slice(0, caret);
  const quotes = (before.match(/["“”]/g) ?? []).length;
  if (quotes % 2) return { prefix: "", from: caret, items: [] };
  const prefix = before.match(/[^\s(),"“”=<>~!]*$/)?.[0] ?? "";
  const head = before.slice(0, before.length - prefix.length);
  const field = fieldIndex(fields);
  let expect: FilterTextExpect = "join";
  let f: FilterTextField | undefined;
  let word: string | undefined;
  let viaIs = false;
  try {
    const parser = new Parser(head, field);
    if (parser.tokenCount === 0) expect = "field";
    else parser.parseAll();
  } catch (e) {
    if (!(e instanceof TextError) || e.pos < head.length) {
      return { prefix, from: head.length, items: [] };
    }
    expect = e.expect;
    f = e.field;
    word = e.params.word;
    viaIs = e.viaIs === true;
  }
  let items: string[];
  switch (expect) {
    case "field":
      items = [...fields.map((x) => x.field), "not", "("];
      break;
    case "op":
      items = f ? opItems(f) : [];
      break;
    case "op_not":
      items = f ? opNotItems(f) : [];
      break;
    case "value": {
      const values =
        f?.widget === "select"
          ? (f.options ?? []).map((o) => valueText(o, "select"))
          : f?.widget === "bool"
            ? ["yes", "no"]
            : f?.widget === "text"
              ? ['""']
              : [];
      items = [...(viaIs ? ["empty", "not"] : []), ...values];
      break;
    }
    case "word":
      items = word ? [word] : [];
      break;
    case "close":
      items = ["and", "or", ")"];
      break;
    case "list_next":
      items = [",", ")"];
      break;
    case "join":
      items = ["and", "or"];
      break;
    default:
      items = [];
  }
  const low = prefix.toLowerCase();
  return {
    prefix,
    from: head.length,
    items: items.filter((x) => x.toLowerCase().startsWith(low)),
  };
}
