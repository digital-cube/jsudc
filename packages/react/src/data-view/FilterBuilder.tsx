import {
  type FieldDef,
  type FilterableField,
  type FilterNode,
  type FilterTextResult,
  formatFilterText,
  isCondition,
  lookupOf,
  normalizeFilter,
  parseFilterText,
  type SchemaDoc,
} from "@jsudc/core";
import { ListFilter, Parentheses, Plus, Trash2, X } from "lucide-react";
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { FilterTextMode } from "./FilterText.js";
import {
  addCondition,
  addGroup,
  type Connective,
  type DraftCondition,
  type DraftGroup,
  type DraftNode,
  draftToTree,
  fieldName,
  isChoice,
  LIST_OPS,
  NULLARY_OPS,
  opChoices,
  opKey,
  removeNode,
  replaceNode,
  textFields,
  treeToDraft,
  unfinishedCount,
  ungroup,
  withField,
  withOp,
  wrapInGroup,
} from "./filterDraft.js";
import { EnumPick, LookupPick, NodeWords } from "./filterParts.js";
import {
  type FilterMatchCount,
  type FilterWords,
  opLabel,
  saysSomething,
  useFilterMatchCount,
} from "./filterWords.js";
import { TOOLBAR_CONTROL } from "./toolbarTokens.js";

export {
  conditionToDraft,
  type DraftRow,
  draftToCondition,
  NULLARY_OPS,
} from "./filterDraft.js";

export type { FilterMatchCount };

export interface FilterBuilderProps {
  fields: readonly FilterableField[];
  tree: FilterNode | null;
  onChange: (tree: FilterNode | null) => void;
  fieldLabel: (field: string) => string;
  /** With it, an enum field offers its values and a lookup field its target's rows by label. */
  schema?: Pick<SchemaDoc, "fields"> | undefined;
  /** How deep groups may nest under the root (default: no limit). */
  maxDepth?: number | undefined;
  /**
   * Turns on the footer's "4 of 12 rows match": asked, debounced, for the draft as it would be
   * applied (the host composes it with its search and chips). Off when not given.
   */
  countMatches?:
    | ((tree: FilterNode | null, signal: AbortSignal) => Promise<FilterMatchCount>)
    | undefined;
  /** `false` hides the Builder | Text switch (default: shown). */
  textMode?: boolean | undefined;
}

/** The members of the root group of a tree: what the toolbar shows as pills. */
function rootMembers(tree: FilterNode | null): FilterNode[] {
  if (!tree) return [];
  if (!isCondition(tree) && "and" in tree) return tree.and;
  if (!isCondition(tree) && "or" in tree) return tree.or;
  return [tree];
}

const HOST_PROOF_FORM = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  maxWidth: "none",
  margin: 0,
  padding: 0,
  gap: 0,
} as const;

const btnReset =
  "udc:m-0 udc:max-w-none udc:justify-self-auto udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring";

const TONE: Record<Connective, string> = {
  and: "udc:text-primary",
  or: "udc:text-sem-warning",
};

/** A pair of match / all-any selects: the head of the root and of every group. */
function GroupSwitches({
  g,
  onPatch,
  testId,
}: {
  g: DraftGroup;
  onPatch: (p: Partial<DraftGroup>) => void;
  testId: string;
}) {
  const { t } = useI18n();
  const chip =
    "udc-select-chevron udc:m-0 udc:h-6 udc:w-auto udc:max-w-none udc:appearance-none udc:justify-self-auto udc:rounded-md udc:border udc:border-border udc:bg-surface udc:py-0 udc:pr-6 udc:pl-2 udc:text-[12.5px] udc:font-semibold udc:outline-none udc:[background-position:right_6px_center] udc:focus-visible:ring-2 udc:focus-visible:ring-ring";
  return (
    <>
      <select
        aria-label={t("APP", "FILTER_MATCH_LABEL")}
        data-testid={`${testId}-not`}
        value={g.not ? "1" : "0"}
        onChange={(e) => onPatch({ not: e.target.value === "1" })}
        className={cn(
          chip,
          g.not
            ? "udc:border-sem-danger/45 udc:bg-sem-danger-bg udc:text-sem-danger"
            : "udc:text-foreground",
        )}
      >
        <option value="0">{t("APP", "FILTER_MATCH")}</option>
        <option value="1">{t("APP", "FILTER_NOT_MATCH")}</option>
      </select>
      <select
        aria-label={t("APP", "FILTER_MODE_LABEL")}
        data-testid={`${testId}-mode`}
        value={g.mode}
        onChange={(e) => onPatch({ mode: e.target.value as Connective })}
        className={cn(chip, TONE[g.mode])}
      >
        <option value="and">{t("APP", "FILTER_ALL")}</option>
        <option value="or">{t("APP", "FILTER_ANY")}</option>
      </select>
    </>
  );
}

interface Ctx {
  fields: readonly FilterableField[];
  words: FilterWords;
  schema: Pick<SchemaDoc, "fields"> | undefined;
  maxDepth: number;
  condIndex: Map<string, number>;
  groupIndex: Map<string, number>;
  edit: (fn: (root: DraftGroup) => DraftGroup) => void;
  root: DraftGroup;
}

function JoinCell({ parent, index, depth }: { parent: DraftGroup; index: number; depth: number }) {
  const { t } = useI18n();
  const first = index === 0;
  return (
    <span
      className={cn(
        "udc-fb-join udc:text-xs",
        first ? "udc:text-muted-foreground" : cn("udc:font-semibold", TONE[parent.mode]),
      )}
    >
      {first ? (depth === 0 ? t("APP", "FILTER_WHERE") : "") : t("APP", parent.mode.toUpperCase())}
    </span>
  );
}

function IconButton({
  label,
  onClick,
  danger,
  className,
  children,
  testId,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  className?: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        btnReset,
        "udc:inline-grid udc:size-7 udc:w-7 udc:shrink-0 udc:place-items-center udc:rounded-md udc:bg-transparent udc:p-0 udc:text-muted-foreground udc:hover:bg-muted udc:hover:text-foreground",
        danger && "udc:hover:bg-sem-danger-bg udc:hover:text-sem-danger",
        className,
      )}
    >
      {children}
    </button>
  );
}

function ConditionRow({
  d,
  parent,
  index,
  depth,
  ctx,
}: {
  d: DraftCondition;
  parent: DraftGroup;
  index: number;
  depth: number;
  ctx: Ctx;
}) {
  const { Select } = useUiKit();
  const { t } = useI18n();
  const n = ctx.condIndex.get(d.id) ?? 0;
  const f = ctx.fields.find((x) => x.field === d.field);
  const set = (next: DraftCondition) => ctx.edit((r) => replaceNode(r, d.id, () => next));
  const boolOnly = f?.widget === "bool" && d.op === "eq";
  // A label wraps instead of being cut: in a deep group or on a phone the column is narrow.
  const selectCls =
    "udc:h-auto udc:min-h-8 udc:max-w-none udc:justify-self-stretch udc:py-1 udc:leading-tight udc:[&>span]:whitespace-normal";
  return (
    <div
      data-testid={`fb-row-${n}`}
      data-kind="cond"
      data-bool={boolOnly || undefined}
      className="udc-fb-row"
    >
      <JoinCell parent={parent} index={index} depth={depth} />
      <div className="udc-fb-field udc:min-w-0">
        <Select
          aria-label={t("APP", "FILTER_FIELD")}
          data-testid={`fb-field-${n}`}
          className={selectCls}
          value={d.field || undefined}
          onValueChange={(field) => set(withField(d, field, ctx.fields))}
          options={ctx.fields.map((x) => ({ value: x.field, label: ctx.words.name(x.field) }))}
        />
      </div>
      {boolOnly ? null : (
        <div className="udc-fb-op udc:min-w-0">
          <Select
            aria-label={t("APP", "FILTER_OP")}
            data-testid={`fb-op-${n}`}
            className={selectCls}
            value={opKey(d.op, d.neg)}
            onValueChange={(key) => set(withOp(d, key))}
            options={opChoices(f).map((o) => ({
              value: o.key,
              label: opLabel(t, o.op, o.neg, f?.widget),
            }))}
          />
        </div>
      )}
      <ValueCell d={d} n={n} field={f} schema={ctx.schema} onChange={set} wide={boolOnly} />
      <span className="udc-fb-actions udc:flex udc:gap-0.5">
        {depth < ctx.maxDepth ? (
          <IconButton
            label={t("APP", "FILTER_MAKE_GROUP")}
            testId={`fb-wrap-${n}`}
            className="udc:@max-[470px]:hidden"
            onClick={() => ctx.edit((r) => wrapInGroup(r, d.id, ctx.fields))}
          >
            <Parentheses className="udc:size-3.5" />
          </IconButton>
        ) : null}
        <IconButton
          label={t("APP", "REMOVE")}
          testId={`fb-remove-${n}`}
          danger
          onClick={() => ctx.edit((r) => removeNode(r, d.id))}
        >
          <Trash2 className="udc:size-3.5" />
        </IconButton>
      </span>
    </div>
  );
}

function ValueCell({
  d,
  n,
  field: f,
  schema,
  onChange,
  wide,
}: {
  d: DraftCondition;
  n: number;
  field: FilterableField | undefined;
  schema: Pick<SchemaDoc, "fields"> | undefined;
  onChange: (d: DraftCondition) => void;
  wide: boolean;
}) {
  const { Input, Segmented, DatePicker, DateRangePicker } = useUiKit();
  const { t } = useI18n();
  const cell = cn("udc-fb-value udc:min-w-0", wide && "udc-fb-span2");
  if (NULLARY_OPS.includes(d.op)) return <div className={cell} data-empty="" />;
  const widget = f?.widget ?? "text";
  const missingCls = "udc:border-dashed udc:border-sem-warning";

  if (widget === "bool") {
    const v = d.value === "true" || d.value === "false" ? d.value : "";
    return (
      <div className={cell}>
        <Segmented
          aria-label={t("APP", "FILTER_VALUE")}
          data-testid={`fb-value-${n}`}
          value={v as "true" | "false"}
          onChange={(value) => onChange({ ...d, value })}
          className={cn("udc:border udc:border-border", v === "" && missingCls)}
          options={[
            { value: "true", label: t("APP", "YES"), testId: `fb-value-${n}-yes` },
            { value: "false", label: t("APP", "NO"), testId: `fb-value-${n}-no` },
          ]}
        />
      </div>
    );
  }
  if (isChoice(f) && LIST_OPS.includes(d.op)) {
    const def = schema?.fields[d.field];
    const lookup = lookupOf(def);
    return (
      <div className={cell}>
        {lookup ? (
          <LookupPick
            def={def as FieldDef}
            lookup={lookup}
            value={d.values}
            onChange={(values) => onChange({ ...d, values })}
            testId={`fb-value-${n}`}
            label={t("APP", "FILTER_VALUE")}
          />
        ) : (
          <EnumPick
            options={def?.values ?? []}
            value={d.values}
            onChange={(values) => onChange({ ...d, values })}
            testId={`fb-value-${n}`}
            label={t("APP", "FILTER_VALUE")}
          />
        )}
      </div>
    );
  }
  const list = LIST_OPS.includes(d.op);
  if (widget === "date" && !list) {
    // The kit's date pickers (J7): a civil date, ISO `YYYY-MM-DD`, whatever the browser's locale.
    const missing = (v: string) => v.trim() === "";
    const pickerCls = (empty: boolean) =>
      cn(
        "udc:w-full udc:max-w-none",
        empty && "udc:[&>button]:border-dashed udc:[&>button]:border-sem-warning",
      );
    if (d.op === "between") {
      return (
        <div className={cell}>
          <DateRangePicker
            aria-label={t("APP", "FILTER_VALUE")}
            aria-invalid={missing(d.value) || missing(d.value2) ? true : undefined}
            data-testid={`fb-value-${n}`}
            className={pickerCls(missing(d.value) || missing(d.value2))}
            value={d.value || d.value2 ? { from: d.value || null, to: d.value2 || null } : null}
            onChange={(r) => onChange({ ...d, value: r?.from ?? "", value2: r?.to ?? "" })}
          />
        </div>
      );
    }
    return (
      <div className={cell}>
        <DatePicker
          aria-label={t("APP", "FILTER_VALUE")}
          aria-invalid={missing(d.value) ? true : undefined}
          data-testid={`fb-value-${n}`}
          className={pickerCls(missing(d.value))}
          value={d.value || null}
          onChange={(v) => onChange({ ...d, value: v ?? "" })}
        />
      </div>
    );
  }
  const type = list ? "text" : widget === "number" ? "number" : "text";
  const input = (key: "value" | "value2", testId: string, label: string, placeholder: string) => (
    <Input
      type={type}
      aria-label={label}
      aria-invalid={d[key].trim() === "" ? true : undefined}
      data-testid={testId}
      placeholder={placeholder}
      className={cn(
        "udc:m-0 udc:h-8 udc:max-w-none udc:justify-self-stretch udc:py-0",
        d[key].trim() === "" && missingCls,
      )}
      value={d[key]}
      onChange={(e) => onChange({ ...d, [key]: e.target.value })}
    />
  );
  if (d.op === "between") {
    return (
      <div
        className={cn(
          cell,
          "udc:grid udc:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] udc:items-center udc:gap-1.5",
        )}
      >
        {input("value", `fb-value-${n}`, t("APP", "MIN"), t("APP", "MIN"))}
        <span className="udc:text-xs udc:text-muted-foreground">{t("APP", "AND")}</span>
        {input("value2", `fb-value2-${n}`, t("APP", "MAX"), t("APP", "MAX"))}
      </div>
    );
  }
  return (
    <div className={cell}>
      {input(
        "value",
        `fb-value-${n}`,
        t("APP", "FILTER_VALUE"),
        list ? t("APP", "FILTER_LIST_HINT") : t("APP", "FILTER_VALUE"),
      )}
    </div>
  );
}

function GroupRow({
  g,
  parent,
  index,
  depth,
  ctx,
}: {
  g: DraftGroup;
  parent: DraftGroup;
  index: number;
  depth: number;
  ctx: Ctx;
}) {
  const { t } = useI18n();
  const n = ctx.groupIndex.get(g.id) ?? 0;
  return (
    <div data-kind="group" className="udc-fb-row">
      <JoinCell parent={parent} index={index} depth={depth} />
      <div
        data-fb-group={g.id}
        data-testid={`fb-group-${n}`}
        data-mode={g.mode}
        data-not={g.not || undefined}
        className={cn(
          "udc-fb-group udc:flex udc:min-w-0 udc:flex-col udc:gap-2 udc:rounded-lg udc:border udc:border-l-[3px] udc:border-border-strong udc:bg-muted/50 udc:transition-shadow",
          g.mode === "and" ? "udc:border-l-primary" : "udc:border-l-sem-warning",
          g.not &&
            "udc:border-dashed udc:[border-left-style:solid] udc:border-l-sem-danger udc:bg-sem-danger/4",
        )}
      >
        <div className="udc:flex udc:min-h-6.5 udc:flex-wrap udc:items-center udc:gap-1.5 udc:text-[12.5px] udc:text-muted-foreground">
          <span className="udc-fb-group-lead">{t("APP", "FILTER_ROWS_THAT")}</span>
          <GroupSwitches
            g={g}
            testId={`fb-group-${n}`}
            onPatch={(p) =>
              ctx.edit((r) => replaceNode(r, g.id, (x) => ({ ...x, ...p }) as DraftGroup))
            }
          />
          <span>{t("APP", "FILTER_OF")}</span>
          <span className="udc:ml-auto udc:flex udc:items-center udc:gap-0.5">
            <button
              type="button"
              data-testid={`fb-ungroup-${n}`}
              title={t("APP", "FILTER_UNGROUP_HINT")}
              onClick={() => ctx.edit((r) => ungroup(r, g.id))}
              className={cn(
                btnReset,
                "udc:inline-flex udc:h-7 udc:w-auto udc:items-center udc:rounded-md udc:bg-transparent udc:px-2 udc:py-0 udc:text-xs udc:font-semibold udc:text-muted-foreground udc:hover:bg-muted udc:hover:text-foreground",
              )}
            >
              {t("APP", "FILTER_UNGROUP")}
            </button>
            <IconButton
              label={t("APP", "FILTER_REMOVE_GROUP")}
              testId={`fb-group-remove-${n}`}
              danger
              onClick={() => ctx.edit((r) => removeNode(r, g.id))}
            >
              <Trash2 className="udc:size-3.5" />
            </IconButton>
          </span>
        </div>
        <GroupBody g={g} depth={depth + 1} ctx={ctx} />
      </div>
    </div>
  );
}

function GroupBody({ g, depth, ctx }: { g: DraftGroup; depth: number; ctx: Ctx }) {
  const { t } = useI18n();
  const n = g === ctx.root ? "root" : String(ctx.groupIndex.get(g.id) ?? 0);
  const ghost = cn(
    btnReset,
    "udc:inline-flex udc:h-7 udc:w-auto udc:items-center udc:gap-1.5 udc:rounded-md udc:bg-transparent udc:px-2 udc:py-0 udc:text-[12.5px] udc:font-medium udc:text-muted-foreground udc:hover:bg-muted udc:hover:text-foreground",
  );
  return (
    <>
      {g.children.length ? (
        <div className="udc:flex udc:min-w-0 udc:flex-col udc:gap-2">
          {g.children.map((k, i) =>
            k.kind === "cond" ? (
              <ConditionRow key={k.id} d={k} parent={g} index={i} depth={depth} ctx={ctx} />
            ) : (
              <GroupRow key={k.id} g={k} parent={g} index={i} depth={depth} ctx={ctx} />
            ),
          )}
        </div>
      ) : null}
      <div className="udc-fb-adders udc:flex udc:flex-wrap udc:gap-0.5">
        <button
          type="button"
          data-testid={g === ctx.root ? "fb-add" : `fb-add-${n}`}
          className={ghost}
          onClick={() => ctx.edit((r) => addCondition(r, g.id, ctx.fields))}
        >
          <Plus className="udc:size-3.5" />
          {t("APP", "FILTER_ADD")}
        </button>
        {depth < ctx.maxDepth ? (
          <button
            type="button"
            data-testid={g === ctx.root ? "fb-add-group" : `fb-add-group-${n}`}
            className={ghost}
            onClick={() => ctx.edit((r) => addGroup(r, g.id, ctx.fields))}
          >
            <Plus className="udc:size-3.5" />
            {t("APP", "FILTER_ADD_GROUP")}
            <span className="udc:font-normal">( … )</span>
          </button>
        ) : null}
      </div>
    </>
  );
}

/** Conditions and groups in reading order: the index each test id carries. */
function indexDraft(root: DraftGroup) {
  const condIndex = new Map<string, number>();
  const groupIndex = new Map<string, number>();
  const walk = (g: DraftGroup) => {
    for (const k of g.children) {
      if (k.kind === "cond") condIndex.set(k.id, condIndex.size);
      else {
        groupIndex.set(k.id, groupIndex.size);
        walk(k);
      }
    }
  };
  walk(root);
  return { condIndex, groupIndex };
}

export function FilterBuilder({
  fields,
  tree,
  onChange,
  fieldLabel,
  schema,
  maxDepth = Number.POSITIVE_INFINITY,
  countMatches,
  textMode = true,
}: FilterBuilderProps) {
  const { Button, Popover, PopoverContent, PopoverTrigger, Segmented } = useUiKit();
  const { t, intlLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DraftGroup>(() => treeToDraft(null, fields));
  const [view, setView] = useState<"builder" | "text">("builder");
  const [text, setText] = useState("");
  const [hover, setHover] = useState<string | null>(null);
  const name = useCallback((f: string) => fieldName(f, fields, fieldLabel), [fields, fieldLabel]);
  const words = useMemo<FilterWords>(() => ({ fields, name, schema }), [fields, name, schema]);
  const tf = useMemo(() => textFields(fields, schema, name), [fields, schema, name]);
  const parsed = useMemo<FilterTextResult>(
    () => (view === "text" ? parseFilterText(text, tf) : { ok: true, tree: null }),
    [view, text, tf],
  );
  const broken = view === "text" && !parsed.ok;
  const members = rootMembers(tree);
  const count = tree && !isCondition(tree) && "not" in tree ? 1 : members.length;

  const openWith = (o: boolean) => {
    if (o) {
      const d = treeToDraft(tree, fields);
      setDraft(d);
      setText(formatFilterText(normalizeFilter(tree), tf));
      setHover(null);
    }
    setOpen(o);
  };

  const onText = (next: string) => {
    setText(next);
    const r = parseFilterText(next, tf);
    if (r.ok) setDraft(treeToDraft(r.tree, fields));
  };

  const switchView = (v: "builder" | "text") => {
    if (v === view) return;
    if (v === "text") setText(formatFilterText(draftToTree(draft, fields), tf));
    else if (broken) return;
    setView(v);
  };

  const apply = () => {
    if (broken) return;
    onChange(draftToTree(draft, fields));
    setOpen(false);
  };

  const edit = useCallback((fn: (r: DraftGroup) => DraftGroup) => setDraft((r) => fn(r)), []);
  const { condIndex, groupIndex } = useMemo(() => indexDraft(draft), [draft]);
  const ctx: Ctx = { fields, words, schema, maxDepth, condIndex, groupIndex, edit, root: draft };
  const unfinished = view === "builder" ? unfinishedCount(draft, fields) : 0;

  // "4 of 12 rows match": asked for the draft as Apply would send it, debounced.
  const counting = Boolean(countMatches);
  const matches = useFilterMatchCount({
    enabled: open && !broken,
    draft: draftToTree(draft, fields),
    countMatches,
  });

  const fmt = (v: number) => new Intl.NumberFormat(intlLocale).format(v);
  const sentence = saysSomething(draft, words) ? (
    <NodeWords node={draft} top words={words} tokens highlight={hover} />
  ) : (
    <span className="udc:text-muted-foreground">{t("APP", "FILTER_EVERY_ROW")}</span>
  );

  return (
    <Popover open={open} onOpenChange={openWith}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          data-testid="fb-open"
          className={cn("udc:rounded-full", TOOLBAR_CONTROL)}
        >
          <ListFilter className="udc:size-3.5!" />
          {t("APP", "FILTER")}
          {count ? (
            <span
              data-testid="fb-count"
              className="udc:grid udc:h-4 udc:min-w-4 udc:place-items-center udc:rounded-full udc:bg-primary udc:px-1 udc:text-[10px] udc:font-semibold udc:text-primary-foreground"
            >
              {count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="udc-fb-panel udc:w-[min(720px,calc(100vw-2rem))] udc:max-w-none udc:p-0"
        collisionPadding={16}
        data-testid="fb-panel"
      >
        <form
          // Inline: a host's unlayered `form { display: grid; max-width: 22rem }` outranks any
          // layered sheet, the library's included; an inline style it does not.
          style={HOST_PROOF_FORM}
          className="udc:m-0 udc:flex udc:w-full udc:max-w-none udc:flex-col udc:gap-0 udc:p-0"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <div className="udc-fb-pad udc:flex udc:flex-wrap udc:items-center udc:gap-1.5 udc:border-b udc:border-border udc:py-3">
            <span className="udc:mr-1.5 udc:text-sm udc:font-semibold">{t("APP", "FILTER")}</span>
            {view === "builder" ? (
              <span className="udc:inline-flex udc:flex-wrap udc:items-center udc:gap-1.5 udc:text-[12.5px] udc:text-muted-foreground">
                <span>{t("APP", "FILTER_SHOW_ROWS_THAT")}</span>
                <GroupSwitches
                  g={draft}
                  testId="fb-root"
                  onPatch={(p) => setDraft((r) => ({ ...r, ...p }))}
                />
                <span>{t("APP", "FILTER_OF_FOLLOWING")}</span>
              </span>
            ) : null}
            {textMode ? (
              <span className="udc:ml-auto">
                <Segmented
                  aria-label={t("APP", "FILTER_EDIT_AS")}
                  value={view}
                  onChange={switchView}
                  options={[
                    {
                      value: "builder",
                      label: t("APP", "FILTER_BUILDER"),
                      testId: "fb-mode-builder",
                      ...(broken
                        ? { disabled: true, tooltip: t("APP", "FILTER_TEXT_FIX_FIRST") }
                        : {}),
                    },
                    { value: "text", label: t("APP", "FILTER_TEXT"), testId: "fb-mode-text" },
                  ]}
                />
              </span>
            ) : null}
          </div>
          <fieldset
            aria-label={t("APP", "FILTER_TITLE")}
            className="udc-fb-body udc-fb-pad udc-scroll-thin udc:m-0 udc:flex udc:max-w-none udc:min-w-0 udc:flex-col udc:gap-2 udc:overflow-y-auto udc:border-0 udc:pt-3 udc:pb-3.5"
            onMouseOver={(e) => {
              const el = (e.target as HTMLElement).closest("[data-fb-group]");
              setHover(el?.getAttribute("data-fb-group") ?? null);
            }}
            onMouseLeave={() => setHover(null)}
            onFocus={(e) => {
              const el = (e.target as HTMLElement).closest("[data-fb-group]");
              setHover(el?.getAttribute("data-fb-group") ?? null);
            }}
          >
            {view === "text" ? (
              <FilterTextMode
                text={text}
                onText={onText}
                result={parsed}
                fields={tf}
                onApply={apply}
              />
            ) : (
              <>
                {draft.children.length === 0 ? (
                  <div className="udc:pt-3 udc:pb-1 udc:text-center udc:text-[12.5px] udc:text-muted-foreground">
                    {t("APP", "FILTER_EMPTY")}
                  </div>
                ) : null}
                <GroupBody g={draft} depth={0} ctx={ctx} />
              </>
            )}
          </fieldset>
          <div
            data-testid="fb-reads"
            className={cn(
              "udc-fb-reads udc-fb-pad udc:flex udc:items-baseline udc:border-t udc:border-border udc:py-2.5 udc:text-[12.5px] udc:leading-[1.75]",
              broken && "udc:[&>.udc-fb-expr]:opacity-45",
            )}
          >
            <span className="udc:shrink-0 udc:text-[10.5px] udc:font-semibold udc:tracking-wider udc:text-muted-foreground udc:uppercase">
              {t("APP", "FILTER_READS_AS")}
            </span>
            <span className="udc-fb-expr udc:min-w-0" data-testid="fb-reads-expr">
              {sentence}
            </span>
          </div>
          <div className="udc-fb-pad udc:flex udc:flex-wrap udc:items-center udc:justify-between udc:gap-2 udc:rounded-b-lg udc:border-t udc:border-border udc:bg-muted/50 udc:py-2.5">
            <span className="udc:text-[12.5px] udc:text-muted-foreground" data-testid="fb-status">
              {broken ? (
                <span className="udc:text-sem-warning">{t("APP", "FILTER_TEXT_BROKEN")}</span>
              ) : (
                <>
                  {counting && matches?.count != null ? (
                    <span data-testid="fb-match-count">
                      {matches.total != null
                        ? t("APP", "FILTER_MATCH_COUNT", {
                            count: fmt(matches.count),
                            total: fmt(matches.total),
                          })
                        : t("APP", "FILTER_MATCH_COUNT_ONLY", { count: fmt(matches.count) })}
                    </span>
                  ) : null}
                  {unfinished ? (
                    <span className="udc:text-sem-warning" data-testid="fb-unfinished">
                      {counting && matches?.count != null ? " · " : ""}
                      {t(
                        "APP",
                        unfinished === 1 ? "FILTER_UNFINISHED_ONE" : "FILTER_UNFINISHED_MANY",
                        {
                          n: unfinished,
                        },
                      )}
                    </span>
                  ) : null}
                </>
              )}
            </span>
            <span className="udc:ml-auto udc:flex udc:gap-2">
              <Button
                size="sm"
                variant="ghost"
                data-testid="fb-clear"
                onClick={() => {
                  setDraft(treeToDraft(null, fields));
                  setText("");
                }}
              >
                {t("APP", "CLEAR")}
              </Button>
              <Button
                size="sm"
                variant="primary"
                type="submit"
                data-testid="fb-apply"
                disabled={broken}
              >
                {t("APP", "APPLY")}
              </Button>
            </span>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The applied filter as pills: one per member of the root group, a group as one pill in its
 * parentheses, joined by "or" when the root is "any"; a negated root is one pill.
 */
export function FilterPills({
  fields,
  tree,
  onChange,
  fieldLabel,
  schema,
}: {
  fields: readonly FilterableField[];
  tree: FilterNode | null;
  onChange: (tree: FilterNode | null) => void;
  fieldLabel: (field: string) => string;
  /** With it, a condition on a lookup field shows the target's labels, not the keys. */
  schema?: Pick<SchemaDoc, "fields"> | undefined;
}) {
  const { t } = useI18n();
  const name = useCallback((f: string) => fieldName(f, fields, fieldLabel), [fields, fieldLabel]);
  const words = useMemo<FilterWords>(() => ({ fields, name, schema }), [fields, name, schema]);
  const root = useMemo(() => treeToDraft(tree, fields), [tree, fields]);
  if (!tree) return null;
  if (root.not) {
    return (
      <Pill
        index={0}
        neg
        onRemove={() => onChange(null)}
        label={<NodeWords node={root} top words={words} tokens={false} all />}
      />
    );
  }
  const members = rootMembers(tree);
  return (
    <>
      {root.children.map((k: DraftNode, i) => (
        <span key={k.id} className="udc:inline-flex udc:max-w-full udc:items-center udc:gap-1.5">
          {i > 0 && root.mode === "or" ? (
            <span className="udc:text-[11px] udc:font-bold udc:tracking-wide udc:text-sem-warning udc:uppercase">
              {t("APP", "OR")}
            </span>
          ) : null}
          <Pill
            index={i}
            neg={k.kind === "group" && k.not}
            onRemove={() =>
              onChange(
                normalizeFilter(
                  root.mode === "or"
                    ? { or: members.filter((_, j) => j !== i) }
                    : { and: members.filter((_, j) => j !== i) },
                ),
              )
            }
            label={<NodeWords node={k} top={false} words={words} tokens={false} all />}
          />
        </span>
      ))}
    </>
  );
}

function Pill({
  index,
  label,
  onRemove,
  neg,
}: {
  index: number;
  label: ReactNode;
  onRemove: () => void;
  neg?: boolean;
}) {
  const { t } = useI18n();
  const textRef = useRef<HTMLSpanElement>(null);
  // The whole text as the tooltip: a long group is cut to the pill's width.
  useLayoutEffect(() => {
    const el = textRef.current;
    if (el) el.title = el.textContent ?? "";
  });
  return (
    <span
      data-testid={`fb-pill-${index}`}
      data-neg={neg || undefined}
      className={cn(
        "udc:inline-flex udc:min-h-7 udc:max-w-full udc:items-center udc:gap-1.5 udc:rounded-full udc:border udc:py-0.5 udc:pr-1 udc:pl-2.5 udc:text-xs",
        neg
          ? "udc:border-sem-danger/40 udc:bg-sem-danger/7"
          : "udc:border-primary/30 udc:bg-primary/8",
      )}
    >
      <span ref={textRef} className="udc:min-w-0 udc:max-w-[min(36rem,70vw)] udc:truncate">
        {label}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t("APP", "FILTER_REMOVE")}
        data-testid={`fb-pill-remove-${index}`}
        className={cn(
          btnReset,
          "udc:grid udc:size-5 udc:w-5 udc:shrink-0 udc:place-items-center udc:rounded-full udc:bg-transparent udc:p-0 udc:text-muted-foreground udc:hover:bg-primary/15 udc:hover:text-foreground",
        )}
      >
        <X className="udc:size-3" />
      </button>
    </span>
  );
}
