// Pieces the filter builder's panel and its pills share: the words of a condition, a draft
// written as one sentence with its parentheses, and the multi-select of an enum or lookup field.

import {
  type FieldDef,
  type FilterableField,
  type FilterOp,
  type LookupDef,
  lookupOf,
  type SchemaDoc,
} from "@jsudc/core";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useLookupLabels } from "../lookup/LookupValue.js";
import { LOOKUP_OPTIONS_LIMIT, useLookupOptions } from "../lookup/options.js";
import { keyString } from "../lookup/useUdcLookup.js";
import { useUiKit } from "../ui-kit/context.js";
import {
  type DraftCondition,
  type DraftNode,
  draftConditionNode,
  isChoice,
  LIST_OPS,
  NULLARY_OPS,
} from "./filterDraft.js";

type T = ReturnType<typeof useI18n>["t"];

/** The words of an operator: "does not contain", "is before" (a date), "is" (yes/no). */
export function opLabel(t: T, op: FilterOp, neg: boolean, widget: string | undefined): string {
  if (neg) return t("APP", `OP_NOT_${op}`);
  if (widget === "bool" && op === "eq") return t("APP", "OP_BOOL_IS");
  if (widget === "date" && ["eq", "lt", "gt", "lte", "gte"].includes(op)) {
    return t("APP", `OP_DATE_${op}`);
  }
  return t("APP", `OP_${op}`);
}

/** What a sentence needs to know about the fields. */
export interface FilterWords {
  fields: readonly FilterableField[];
  name: (field: string) => string;
  schema?: Pick<SchemaDoc, "fields"> | undefined;
}

/** The labels of the keys a lookup condition holds (the keys until they resolve). */
function LookupLabels({ def, value }: { def: FieldDef; value: unknown }) {
  return <>{useLookupLabels(def, value).join(", ")}</>;
}

/** A condition's value as words: Yes / No, the options, “text”, a formatted number. */
export function ValueWords({ d, words }: { d: DraftCondition; words: FilterWords }) {
  const { t, intlLocale } = useI18n();
  const f = words.fields.find((x) => x.field === d.field);
  const def = words.schema?.fields[d.field];
  if (NULLARY_OPS.includes(d.op)) return null;
  const one = (raw: unknown) => {
    if (f?.widget === "number" && typeof raw === "string" && raw.trim() !== "") {
      const n = Number(raw);
      if (Number.isFinite(n)) return new Intl.NumberFormat(intlLocale).format(n);
    }
    if (typeof raw === "number") return new Intl.NumberFormat(intlLocale).format(raw);
    if (typeof raw === "boolean") return t("APP", raw ? "YES" : "NO");
    return String(raw);
  };
  if (f?.widget === "bool") return <>{t("APP", d.value === "true" ? "YES" : "NO")}</>;
  if (lookupOf(def)) {
    // A lookup shows its target's labels, whatever the op (a link may hold `eq`).
    const keys = d.values.length ? d.values : d.value.split(",").map((x) => x.trim());
    return <LookupLabels def={def as FieldDef} value={keys} />;
  }
  if (isChoice(f) && LIST_OPS.includes(d.op)) return <>{d.values.map(one).join(", ")}</>;
  if (d.op === "between") {
    return (
      <>
        {one(d.value)} {t("APP", "AND")} {one(d.value2)}
      </>
    );
  }
  if (LIST_OPS.includes(d.op)) return <>{d.value}</>;
  return <>{f?.widget === "text" || !f ? `“${d.value}”` : one(d.value)}</>;
}

/** One condition as words: **Field** op value. */
export function ConditionWords({ d, words }: { d: DraftCondition; words: FilterWords }) {
  const { t } = useI18n();
  const f = words.fields.find((x) => x.field === d.field);
  return (
    <>
      <span className="udc:font-semibold">{words.name(d.field)}</span>{" "}
      <span className="udc:text-muted-foreground">{opLabel(t, d.op, d.neg, f?.widget)}</span>
      {NULLARY_OPS.includes(d.op) ? null : (
        <>
          {" "}
          <span className="udc:font-medium udc:text-primary">
            <ValueWords d={d} words={words} />
          </span>
        </>
      )}
    </>
  );
}

const KW_TONE = {
  and: "udc:bg-sem-accent-bg udc:text-primary",
  or: "udc:bg-sem-warning-bg udc:text-sem-warning",
  not: "udc:bg-sem-danger-bg udc:text-sem-danger",
} as const;

/**
 * A draft node as a sentence: unfinished conditions and empty groups say nothing; a group is
 * in parentheses (a negated one with NOT in front). `tokens` writes the connectives as the
 * panel's AND / OR / NOT tokens, otherwise as plain words (a pill). `highlight` lights the
 * group of that id.
 */
export function NodeWords({
  node,
  top,
  words,
  tokens,
  highlight,
  all,
}: {
  node: DraftNode;
  top: boolean;
  words: FilterWords;
  tokens: boolean;
  highlight?: string | null | undefined;
  /** Every condition, finished or not (a pill: an applied filter may name a field not listed). */
  all?: boolean | undefined;
}): ReactNode {
  const { t } = useI18n();
  if (node.kind === "cond") {
    return all || draftConditionNode(node, words.fields) ? (
      <ConditionWords d={node} words={words} />
    ) : null;
  }
  const kw = (w: "and" | "or" | "not") =>
    tokens ? (
      <span
        className={cn(
          "udc:rounded-sm udc:px-1.5 udc:py-px udc:text-[10.5px] udc:font-bold udc:tracking-wide",
          KW_TONE[w],
        )}
      >
        {t("APP", w.toUpperCase()).toLocaleUpperCase()}
      </span>
    ) : (
      <span className="udc:text-muted-foreground">{t("APP", w.toUpperCase())}</span>
    );
  const parts = node.children
    .map((k) => ({
      k,
      el: (
        <NodeWords
          node={k}
          top={false}
          words={words}
          tokens={tokens}
          highlight={highlight}
          all={all}
        />
      ),
      live: all || saysSomething(k, words),
    }))
    .filter((p) => p.live);
  if (parts.length === 0) return null;
  const paren = node.not || (!top && parts.length > 1);
  const p = (s: string) => (
    <span className="udc:px-px udc:font-bold udc:text-muted-foreground">{s}</span>
  );
  return (
    <span
      data-g={node.id}
      className={cn(
        "udc:rounded-sm udc:py-0.5 udc:transition-colors",
        highlight === node.id && "udc:bg-ring/20",
      )}
    >
      {node.not ? <>{kw("not")} </> : null}
      {paren ? p("(") : null}
      {parts.map((x, i) => (
        <span key={x.k.id}>
          {i > 0 ? <> {kw(node.mode)} </> : null}
          {x.el}
        </span>
      ))}
      {paren ? p(")") : null}
    </span>
  );
}

/** Whether a node shows anything in a sentence (a finished condition somewhere in it). */
export function saysSomething(n: DraftNode, words: Pick<FilterWords, "fields">): boolean {
  if (n.kind === "cond") return draftConditionNode(n, words.fields) !== null;
  return n.children.some((k) => saysSomething(k, words));
}

// ---- the multi-select of an enum or lookup field --------------------------------------------

interface PickOption {
  raw: unknown;
  key: string;
  label: string;
}

/** The trigger's look: the chosen values as tags, or a placeholder; marked while empty. */
function PickTrigger({
  labels,
  missing,
  testId,
  label,
}: {
  labels: string[];
  missing: boolean;
  testId: string;
  label: string;
}) {
  const { PopoverTrigger } = useUiKit();
  const { t } = useI18n();
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label={label}
        aria-invalid={missing || undefined}
        data-testid={testId}
        className={cn(
          "udc:m-0 udc:flex udc:h-8 udc:w-full udc:max-w-none udc:min-w-0 udc:items-center udc:gap-1 udc:justify-self-stretch udc:overflow-hidden udc:rounded-md udc:border udc:border-input udc:bg-surface udc:py-0 udc:pr-2 udc:pl-1.5 udc:text-left udc:text-[13px] udc:shadow-xs",
          "udc:focus-visible:border-ring udc:focus-visible:outline-none udc:focus-visible:ring-3 udc:focus-visible:ring-ring/20",
          missing && "udc:border-dashed udc:border-sem-warning",
        )}
      >
        <span className="udc:flex udc:min-w-0 udc:flex-1 udc:items-center udc:gap-1 udc:overflow-hidden">
          {labels.length ? (
            labels.map((l, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: labels may repeat
                key={i}
                className="udc:shrink-0 udc:rounded-full udc:bg-sem-accent-bg udc:px-2 udc:py-px udc:text-xs udc:font-medium udc:text-primary"
              >
                {l}
              </span>
            ))
          ) : (
            <span className="udc:pl-1 udc:text-muted-foreground">{t("APP", "FILTER_CHOOSE")}</span>
          )}
        </span>
        <ChevronDown className="udc:size-3.5 udc:shrink-0 udc:opacity-60" />
      </button>
    </PopoverTrigger>
  );
}

function PickList({
  options,
  selected,
  onToggle,
  testId,
}: {
  options: readonly PickOption[];
  selected: readonly unknown[];
  onToggle: (raw: unknown) => void;
  testId: string;
}) {
  const { Checkbox } = useUiKit();
  const keys = new Set(selected.map(keyString));
  return (
    <>
      {options.map((o) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: the Radix checkbox inside is the control
        <label
          key={o.key}
          style={{ display: "flex", maxWidth: "none", margin: 0 }}
          data-testid={`${testId}-option-${o.key}`}
          className="udc:m-0 udc:flex udc:h-7 udc:w-full udc:max-w-none udc:cursor-pointer udc:items-center udc:gap-2 udc:rounded-md udc:px-1.5 udc:py-0 udc:text-[13px] udc:hover:bg-hover"
        >
          <Checkbox
            className="udc:m-0 udc:p-0"
            checked={keys.has(o.key)}
            onCheckedChange={() => onToggle(o.raw)}
          />
          <span className="udc:truncate">{o.label}</span>
        </label>
      ))}
    </>
  );
}

const toggleIn = (list: readonly unknown[], raw: unknown): unknown[] => {
  const k = keyString(raw);
  return list.some((v) => keyString(v) === k)
    ? list.filter((v) => keyString(v) !== k)
    : [...list, raw];
};

/** An enum field's options as a checkbox list, a search box when there are many. */
export function EnumPick({
  options,
  value,
  onChange,
  testId,
  label,
}: {
  options: readonly string[];
  value: readonly unknown[];
  onChange: (values: unknown[]) => void;
  testId: string;
  label: string;
}) {
  const { Input, Popover, PopoverContent } = useUiKit();
  const { t } = useI18n();
  const [needle, setNeedle] = useState("");
  const shown = needle
    ? options.filter((o) => o.toLocaleLowerCase().includes(needle.toLocaleLowerCase()))
    : options;
  return (
    <Popover onOpenChange={(o) => !o && setNeedle("")}>
      <PickTrigger
        labels={value.map(String)}
        missing={value.length === 0}
        testId={testId}
        label={label}
      />
      <PopoverContent className="udc:w-60 udc:p-2" data-testid={`${testId}-panel`}>
        {options.length > 8 ? (
          <Input
            autoFocus
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
            placeholder={t("APP", "OPTIONS_FILTER")}
            aria-label={t("APP", "OPTIONS_FILTER")}
            className="udc:mb-2 udc:h-7 udc:text-xs"
          />
        ) : null}
        <div className="udc-scroll-thin udc:-mx-1 udc:max-h-64 udc:overflow-y-auto udc:px-1">
          <PickList
            options={shown.map((o) => ({ raw: o, key: o, label: o }))}
            selected={value}
            onToggle={(raw) => onChange(toggleIn(value, raw))}
            testId={testId}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A lookup field's target rows by their label; a search box once there are more than the limit. */
export function LookupPick({
  def,
  lookup,
  value,
  onChange,
  testId,
  label,
}: {
  def: FieldDef;
  lookup: LookupDef;
  value: readonly unknown[];
  onChange: (values: unknown[]) => void;
  testId: string;
  label: string;
}) {
  const { Input, Popover, PopoverContent, Spinner } = useUiKit();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [needle, setNeedle] = useState("");
  const all = useLookupOptions(lookup, "", { enabled: open });
  const searchable = (all.total ?? 0) > LOOKUP_OPTIONS_LIMIT;
  const found = useLookupOptions(lookup, needle, { enabled: open && searchable && needle !== "" });
  const shown = searchable && needle ? found : all;
  const labels = useLookupLabels(def, value);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setNeedle("");
      }}
    >
      <PickTrigger labels={labels} missing={value.length === 0} testId={testId} label={label} />
      <PopoverContent className="udc:w-64 udc:p-2" data-testid={`${testId}-panel`}>
        {searchable ? (
          <Input
            autoFocus
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
            placeholder={t("APP", "LOOKUP_SEARCH")}
            aria-label={t("APP", "LOOKUP_SEARCH")}
            className="udc:mb-2 udc:h-7 udc:text-xs"
          />
        ) : null}
        <div className="udc-scroll-thin udc:-mx-1 udc:max-h-64 udc:overflow-y-auto udc:px-1">
          {shown.isLoading ? (
            <div className="udc:flex udc:h-10 udc:items-center udc:justify-center">
              <Spinner />
            </div>
          ) : (
            <PickList
              options={shown.options}
              selected={value}
              onToggle={(raw) => onChange(toggleIn(value, raw))}
              testId={testId}
            />
          )}
          {!shown.isLoading && shown.options.length === 0 ? (
            <div className="udc:px-1.5 udc:py-2 udc:text-xs udc:text-muted-foreground">
              {t("APP", "LOOKUP_NO_MATCH")}
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
