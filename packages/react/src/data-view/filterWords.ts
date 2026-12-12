// The words of a filter draft as data (React Native 2/19): the "Reads as"
// sentence of the filter builder and its pills, as a list of tokens each platform draws its
// own way. The web's `NodeWords` (filterParts.tsx) renders these tokens; so will a native
// builder. Also the debounced "4 of 12 rows match" request.

import {
  type FieldDef,
  type FilterableField,
  type FilterNode,
  type FilterOp,
  lookupOf,
  type SchemaDoc,
} from "@jsudc/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Translate } from "../lib/translate.js";
import type { DatePatterns } from "../table/format.js";
import { formatPatternParts, parseIsoParts } from "../table/transforms.js";
import {
  type DraftCondition,
  type DraftNode,
  draftConditionNode,
  isChoice,
  LIST_OPS,
  NULLARY_OPS,
} from "./filterDraft.js";

/**
 * The words of an operator: "does not contain", "is before" (a date), "is" (yes/no).
 */
export function opLabel(
  t: Translate,
  op: FilterOp,
  neg: boolean,
  widget: string | undefined,
): string {
  if (neg) return t("APP", `OP_NOT_${op}`);
  if (widget === "bool" && op === "eq") return t("APP", "OP_BOOL_IS");
  if (widget === "date" && ["eq", "lt", "gt", "lte", "gte"].includes(op)) {
    return t("APP", `OP_DATE_${op}`);
  }
  return t("APP", `OP_${op}`);
}

/**
 * What a sentence needs to know about the fields.
 */
export interface FilterWords {
  fields: readonly FilterableField[];
  name: (field: string) => string;
  schema?: Pick<SchemaDoc, "fields"> | undefined;
}

/**
 * Whether a node shows anything in a sentence (a finished condition somewhere in it).
 */
export function saysSomething(n: DraftNode, words: Pick<FilterWords, "fields">): boolean {
  if (n.kind === "cond") return draftConditionNode(n, words.fields) !== null;
  return n.children.some((k) => saysSomething(k, words));
}

/**
 * What a token of the sentence is: a field's name, an operator's words, a value, a group's
 * AND / OR between its members, a parenthesis around a group, the NOT before a negated group.
 */
export type FilterWordKind = "field" | "operator" | "value" | "connective" | "paren" | "not";

/**
 * One token of a draft's sentence.
 */
export interface FilterWordToken {
  kind: FilterWordKind;
  /**
   * The words. A connective or NOT as the translation says it ("and", "nicht"): a platform
   * drawing them as keyword badges upper-cases them itself. A lookup value: its keys, until a
   * platform resolves them to labels (`lookup`).
   */
  text: string;
  /** A space goes before this token. */
  space: boolean;
  /** The innermost group the token belongs to; `null` for a condition worded alone. */
  group: string | null;
  /** Every group the token is inside, the outermost first (each group's id, as in the draft). */
  groups: readonly string[];
  /** The condition a `field`, `operator` or `value` token words. */
  condition?: string;
  /** A `connective`'s or a `not`'s keyword. */
  keyword?: "and" | "or" | "not";
  /** A `paren`'s side. */
  paren?: "(" | ")";
  /** A `value` on a lookup field: its keys, shown by the target's labels where they resolve. */
  lookup?: { def: FieldDef; keys: readonly unknown[] };
}

export interface FilterWordsOptions {
  words: FilterWords;
  t: Translate;
  /** The locale numbers are written in (`useI18n().intlLocale` on the web). */
  intlLocale: string;
  /** The node is the draft's root: a group of several members needs no parentheses there. */
  top: boolean;
  /** Every condition, finished or not (a pill: an applied filter may name a field not listed). */
  all?: boolean | undefined;
  /**
   * The app's date patterns (`useDatePatterns()`): a date field's operand in `date` (a day,
   * `13/04/2022`), one with a time in `dateTime`. Without them an operand is written as it is
   * stored (`2022-04-13`).
   */
  dates?: DatePatterns | undefined;
}

/**
 * A date field's operand in the app's pattern, read as written (an operand is a civil day the
 * user picked, not an instant to move), or `null` when no pattern covers it.
 */
function dateOperand(raw: unknown, dates: DatePatterns | undefined, intlLocale: string) {
  if (typeof raw !== "string") return null;
  const timed = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(raw);
  const pattern = timed ? dates?.dateTime : dates?.date;
  const parts = pattern ? parseIsoParts(raw) : null;
  return pattern && parts ? formatPatternParts(parts, pattern, intlLocale) : null;
}

/** A condition's value as words: Yes / No, the options, “text”, a formatted number, a date. */
function valueWords(
  d: DraftCondition,
  words: FilterWords,
  t: Translate,
  intlLocale: string,
  dates: DatePatterns | undefined,
): Pick<FilterWordToken, "text" | "lookup"> | null {
  const f = words.fields.find((x) => x.field === d.field);
  const def = words.schema?.fields[d.field];
  if (NULLARY_OPS.includes(d.op)) return null;
  const one = (raw: unknown) => {
    if (f?.widget === "date") {
      const text = dateOperand(raw, dates, intlLocale);
      if (text !== null) return text;
    }
    if (f?.widget === "number" && typeof raw === "string" && raw.trim() !== "") {
      const n = Number(raw);
      if (Number.isFinite(n)) return new Intl.NumberFormat(intlLocale).format(n);
    }
    if (typeof raw === "number") return new Intl.NumberFormat(intlLocale).format(raw);
    if (typeof raw === "boolean") return t("APP", raw ? "YES" : "NO");
    return String(raw);
  };
  if (f?.widget === "bool") return { text: t("APP", d.value === "true" ? "YES" : "NO") };
  if (lookupOf(def)) {
    // A lookup shows its target's labels, whatever the op (a link may hold `eq`).
    const keys = d.values.length ? d.values : d.value.split(",").map((x) => x.trim());
    return { text: keys.map(String).join(", "), lookup: { def: def as FieldDef, keys } };
  }
  if (isChoice(f) && LIST_OPS.includes(d.op)) return { text: d.values.map(one).join(", ") };
  if (d.op === "between") return { text: `${one(d.value)} ${t("APP", "AND")} ${one(d.value2)}` };
  if (LIST_OPS.includes(d.op)) return { text: d.value };
  return { text: f?.widget === "text" || !f ? `“${d.value}”` : one(d.value) };
}

/**
 * A draft node as a sentence, token by token: unfinished conditions and empty groups say
 * nothing (unless `all`); a group is in parentheses when it is negated (NOT in front) or, below
 * the root, has more than one member; members are joined by the group's AND / OR.
 */
export function filterWordTokens(node: DraftNode, opts: FilterWordsOptions): FilterWordToken[] {
  const { words, t, intlLocale, all, dates } = opts;
  const out: FilterWordToken[] = [];
  let space = false;
  const push = (tok: Omit<FilterWordToken, "space">) => {
    out.push({ ...tok, space });
    space = false;
  };

  const condition = (d: DraftCondition, groups: readonly string[]) => {
    if (!all && !draftConditionNode(d, words.fields)) return;
    const group = groups[groups.length - 1] ?? null;
    const f = words.fields.find((x) => x.field === d.field);
    push({ kind: "field", text: words.name(d.field), group, groups, condition: d.id });
    space = true;
    push({
      kind: "operator",
      text: opLabel(t, d.op, d.neg, f?.widget),
      group,
      groups,
      condition: d.id,
    });
    const value = valueWords(d, words, t, intlLocale, dates);
    if (value) {
      space = true;
      push({ kind: "value", ...value, group, groups, condition: d.id });
    }
  };

  const walk = (n: DraftNode, top: boolean, outer: readonly string[]) => {
    if (n.kind === "cond") {
      condition(n, outer);
      return;
    }
    const live = n.children.filter((k) => all || saysSomething(k, words));
    if (live.length === 0) return;
    const groups = [...outer, n.id];
    const paren = n.not || (!top && live.length > 1);
    if (n.not) {
      push({ kind: "not", text: t("APP", "NOT"), keyword: "not", group: n.id, groups });
      space = true;
    }
    if (paren) push({ kind: "paren", text: "(", paren: "(", group: n.id, groups });
    live.forEach((k, i) => {
      if (i > 0) {
        space = true;
        push({
          kind: "connective",
          text: t("APP", n.mode.toUpperCase()),
          keyword: n.mode,
          group: n.id,
          groups,
        });
        space = true;
      }
      walk(k, false, groups);
    });
    if (paren) push({ kind: "paren", text: ")", paren: ")", group: n.id, groups });
  };

  walk(node, opts.top, []);
  return out;
}

/**
 * The sentence as one string (the tokens' text with their spaces): a pill's tooltip, a test.
 */
export function filterWordsText(tokens: readonly FilterWordToken[]): string {
  return tokens.map((tok) => (tok.space ? ` ${tok.text}` : tok.text)).join("");
}

/**
 * What the footer says the draft would leave: `count` of `total` rows (either may be unknown).
 */
export interface FilterMatchCount {
  count: number | null;
  total: number | null;
}

/**
 * Asks how many rows a draft would leave: the draft in place of the applied tree, composed with
 * the search, the chips and the host's filter (`useDataViewModel` returns one as
 * `countMatches`).
 */
export type CountMatches = (
  draft: FilterNode | null,
  signal: AbortSignal,
) => Promise<FilterMatchCount>;

export interface UseFilterMatchCountOptions {
  /** Ask at all: the builder is open, the host turned counting on, the draft reads. */
  enabled: boolean;
  /** The draft as Apply would send it. */
  draft: FilterNode | null;
  countMatches: CountMatches | undefined;
  /** How long the draft must stay the same before it is asked (default 350 ms). */
  delayMs?: number | undefined;
}

/**
 * The builder's "4 of 12 rows match": `countMatches` asked for the draft once it stays the same
 * for `delayMs`, the request before it aborted. `null` until the first answer; the last answer
 * stays while a newer one is on its way.
 */
export function useFilterMatchCount({
  enabled,
  draft,
  countMatches,
  delayMs = 350,
}: UseFilterMatchCountOptions): FilterMatchCount | null {
  const draftJson = JSON.stringify(draft);
  const [matches, setMatches] = useState<FilterMatchCount | null>(null);
  const countRef = useRef(countMatches);
  useLayoutEffect(() => {
    countRef.current = countMatches;
  });
  const counting = Boolean(countMatches);
  useEffect(() => {
    if (!enabled || !counting) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      countRef.current?.(JSON.parse(draftJson) as FilterNode | null, ctl.signal).then(
        (m) => !ctl.signal.aborted && setMatches(m),
        () => undefined,
      );
    }, delayMs);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [enabled, counting, draftJson, delayMs]);
  return matches;
}
