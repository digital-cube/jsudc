// Pieces the filter builder's panel and its pills share: the words of a condition, a draft
// written as one sentence with its parentheses, and the multi-select of an enum or lookup field.

import type { FieldDef, LookupDef } from "@jsudc/core";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useLookupLabels } from "../lookup/LookupValue.js";
import { LOOKUP_OPTIONS_LIMIT, useLookupOptions } from "../lookup/options.js";
import { keyString } from "../lookup/useUdcLookup.js";
import { useUiKit } from "../ui-kit/context.js";
import type { DraftCondition, DraftNode } from "./filterDraft.js";
import {
  type FilterWords,
  type FilterWordToken,
  filterWordTokens,
  opLabel,
  saysSomething,
} from "./filterWords.js";

export { type FilterWords, opLabel, saysSomething };

/** The labels of the keys a lookup condition holds (the keys until they resolve). */
function LookupLabels({ def, value }: { def: FieldDef; value: unknown }) {
  return <>{useLookupLabels(def, value).join(", ")}</>;
}

/** A value token's words: a lookup's labels as they resolve, else the token's text. */
function ValueText({ tok }: { tok: FilterWordToken }) {
  return tok.lookup ? <LookupLabels def={tok.lookup.def} value={tok.lookup.keys} /> : tok.text;
}

/** A condition's value as words: Yes / No, the options, “text”, a formatted number. */
export function ValueWords({ d, words }: { d: DraftCondition; words: FilterWords }) {
  const { t, intlLocale, datePatterns: dates } = useI18n();
  const tok = filterWordTokens(d, { words, t, intlLocale, top: false, all: true, dates }).find(
    (x) => x.kind === "value",
  );
  return tok ? <ValueText tok={tok} /> : null;
}

/** One condition as words: **Field** op value. */
export function ConditionWords({ d, words }: { d: DraftCondition; words: FilterWords }) {
  const { t, intlLocale, datePatterns: dates } = useI18n();
  return (
    <WordTokens
      list={filterWordTokens(d, { words, t, intlLocale, top: false, all: true, dates })}
      tokens={false}
    />
  );
}

const KW_TONE = {
  and: "udc:bg-sem-accent-bg udc:text-primary",
  or: "udc:bg-sem-warning-bg udc:text-sem-warning",
  not: "udc:bg-sem-danger-bg udc:text-sem-danger",
} as const;

/** One token as the web draws it. */
function WordToken({ tok, tokens }: { tok: FilterWordToken; tokens: boolean }): ReactNode {
  switch (tok.kind) {
    case "field":
      return <span className="udc:font-semibold">{tok.text}</span>;
    case "operator":
      return <span className="udc:text-muted-foreground">{tok.text}</span>;
    case "value":
      return (
        <span className="udc:font-medium udc:text-primary">
          <ValueText tok={tok} />
        </span>
      );
    case "paren":
      return <span className="udc:px-px udc:font-bold udc:text-muted-foreground">{tok.text}</span>;
    default:
      return tokens ? (
        <span
          className={cn(
            "udc:rounded-sm udc:px-1.5 udc:py-px udc:text-[10.5px] udc:font-bold udc:tracking-wide",
            KW_TONE[tok.keyword ?? "and"],
          )}
        >
          {tok.text.toLocaleUpperCase()}
        </span>
      ) : (
        <span className="udc:text-muted-foreground">{tok.text}</span>
      );
  }
}

/**
 * The tokens of a sentence drawn inline, each group in a `data-g` span (`highlight` lights the
 * group of that id) and the spaces where the model puts them.
 */
function WordTokens({
  list,
  tokens,
  highlight,
}: {
  list: readonly FilterWordToken[];
  tokens: boolean;
  highlight?: string | null | undefined;
}): ReactNode {
  interface Frame {
    id: string;
    children: ReactNode[];
  }
  const root: Frame = { id: "", children: [] };
  const stack: Frame[] = [root];
  const top = () => stack[stack.length - 1] as Frame;
  const close = () => {
    const f = stack.pop() as Frame;
    top().children.push(
      <span
        key={`g-${f.id}`}
        data-g={f.id}
        className={cn(
          "udc:rounded-sm udc:py-0.5 udc:transition-colors",
          highlight === f.id && "udc:bg-ring/20",
        )}
      >
        {f.children}
      </span>,
    );
  };
  list.forEach((tok, i) => {
    // Close the groups this token is not in, then open the ones it enters.
    let common = 0;
    while (
      common < stack.length - 1 &&
      common < tok.groups.length &&
      stack[common + 1]?.id === tok.groups[common]
    ) {
      common++;
    }
    while (stack.length - 1 > common) close();
    if (tok.space) top().children.push(" ");
    for (const id of tok.groups.slice(common)) stack.push({ id, children: [] });
    // biome-ignore lint/suspicious/noArrayIndexKey: a sentence's tokens have no id of their own
    top().children.push(<WordToken key={`t-${i}`} tok={tok} tokens={tokens} />);
  });
  while (stack.length > 1) close();
  return root.children.length ? root.children : null;
}

/**
 * A draft node as a sentence: unfinished conditions and empty groups say nothing; a group is
 * in parentheses (a negated one with NOT in front). `tokens` writes the connectives as the
 * panel's AND / OR / NOT tokens, otherwise as plain words (a pill). `highlight` lights the
 * group of that id. The words come from `filterWordTokens`, which a native builder draws too.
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
  const { t, intlLocale, datePatterns: dates } = useI18n();
  const list = filterWordTokens(node, { words, t, intlLocale, top, all, dates });
  return <WordTokens list={list} tokens={tokens} highlight={highlight} />;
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
