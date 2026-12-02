// The filter builder on a phone (spec 2026-11-30 §5.6, React Native 8/19): the builder of pull
// request #10 with its model and rules unchanged — `filterDraft.ts` and the words model of
// `@jsudc/react/headless`, `parseFilterText` / `formatFilterText` / `filterTextSuggestions` /
// `normalizeFilter` of `@jsudc/core` — laid out for a narrow screen. A pushed screen: "Builder |
// Text" at the top, the draft in the middle, and a footer that stays (the "Reads as" sentence,
// the unfinished count, the match count, Clear and Apply).
import {
  type FieldDef,
  type FilterableField,
  type FilterNode,
  type FilterTextResult,
  formatFilterText,
  lookupOf,
  normalizeFilter,
  parseFilterText,
  type SchemaDoc,
} from "@jsudc/core";
import {
  addCondition,
  addGroup,
  type Connective,
  type CountMatches,
  type DraftCondition,
  type DraftGroup,
  draftToTree,
  type FilterWords,
  fieldName,
  isChoice,
  LIST_OPS,
  NULLARY_OPS,
  opChoices,
  opKey,
  opLabel,
  removeNode,
  replaceNode,
  saysSomething,
  textFields,
  treeToDraft,
  unfinishedCount,
  ungroup,
  useFilterMatchCount,
  withField,
  withOp,
  wrapInGroup,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import {
  EllipsisIcon,
  ParenthesesIcon,
  PlusIcon,
  Trash2Icon,
  UngroupIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useKitT } from "../../i18n/useKitT.js";
import { useNativeUiKit } from "../../kit/context.js";
import { isoText, parseIsoText } from "../../kit/pickers.js";
import { type MenuItem, MIN_TOUCH } from "../../kit/types.js";
import { useScreenInsets } from "../../platform/insets.js";
import { useSheetKeyboardOffset } from "../../platform/keyboard.js";
import { fontFamilyOf, useUdcTheme } from "../../theme/theme.js";
import { FilterTextMode, SuggestionChips, useSuggestions } from "./FilterTextMode.js";
import {
  GROUP_BORDER,
  GROUP_BORDER_LEFT,
  groupInner,
  groupPadding,
  insertSuggestion,
} from "./model.js";
import { EnumPick, LookupPick, SelectButton, Toggle, ValueInput } from "./parts.js";
import { useNodeTokens, WordTokens } from "./words.js";

/**
 * The builder screen's props: the web `FilterBuilder`'s, with `open` / `onClose` for the screen.
 */
export interface FilterBuilderScreenProps {
  open: boolean;
  /** Leave without applying (Cancel, the back gesture). */
  onClose: () => void;
  fields: readonly FilterableField[];
  /** The applied tree: the draft starts from it each time the screen opens. */
  tree: FilterNode | null;
  /** Apply: `normalizeFilter` of the draft (`null` for no condition); the screen then closes. */
  onApply: (tree: FilterNode | null) => void;
  fieldLabel: (field: string) => string;
  /** With it, an enum field offers its values and a lookup field its target's rows by label. */
  schema?: Pick<SchemaDoc, "fields"> | undefined;
  /** How deep groups may nest under the root (default: no limit). */
  maxDepth?: number | undefined;
  /** Turns on the footer's "4 of 12 rows match" (`useDataViewModel`'s `countMatches`). */
  countMatches?: CountMatches | undefined;
  /** `false` hides the Builder | Text switch (default: shown). */
  textMode?: boolean | undefined;
}

type MenuTarget = { id: string; kind: "cond" | "group"; depth: number };

interface Ctx {
  fields: readonly FilterableField[];
  words: FilterWords;
  schema: Pick<SchemaDoc, "fields"> | undefined;
  maxDepth: number;
  condIndex: Map<string, number>;
  groupIndex: Map<string, number>;
  edit: (fn: (root: DraftGroup) => DraftGroup) => void;
  root: DraftGroup;
  highlight: string | null;
  point: (id: string) => void;
  menu: (target: MenuTarget) => void;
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

function useTone() {
  const c = useUdcTheme().colors;
  return (mode: Connective) => (mode === "and" ? c.primary : c.semWarning);
}

/** The word that leads a member: "Where" first, then the group's "and" / "or". */
function Lead({ parent, index }: { parent: DraftGroup; index: number }) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const tone = useTone();
  const first = index === 0;
  return (
    <Text
      style={[
        styles.lead,
        {
          color: first ? theme.colors.mutedForeground : tone(parent.mode),
          fontWeight: first ? "500" : "700",
          fontFamily: fontFamilyOf(theme, "sans"),
        },
      ]}
    >
      {first ? t("APP", "FILTER_WHERE") : t("APP", parent.mode.toUpperCase())}
    </Text>
  );
}

function GroupSwitches({
  g,
  testId,
  onPatch,
}: {
  g: DraftGroup;
  testId: string;
  onPatch: (p: Partial<DraftGroup>) => void;
}) {
  const { t } = useI18n();
  const c = useUdcTheme().colors;
  const tone = useTone();
  return (
    <>
      <Toggle
        label={t("APP", "FILTER_MATCH_LABEL")}
        value={g.not ? "not" : "match"}
        tone={g.not ? c.semDanger : c.foreground}
        onChange={(v) => onPatch({ not: v === "not" })}
        options={[
          { value: "match", label: t("APP", "FILTER_MATCH"), testID: `${testId}-match` },
          { value: "not", label: t("APP", "FILTER_NOT_MATCH"), testID: `${testId}-not` },
        ]}
      />
      <Toggle
        label={t("APP", "FILTER_MODE_LABEL")}
        value={g.mode}
        tone={tone(g.mode)}
        onChange={(mode) => onPatch({ mode })}
        options={[
          { value: "and", label: t("APP", "FILTER_ALL"), testID: `${testId}-all` },
          { value: "or", label: t("APP", "FILTER_ANY"), testID: `${testId}-any` },
        ]}
      />
    </>
  );
}

function ValueCell({
  d,
  n,
  field: f,
  schema,
  onChange,
}: {
  d: DraftCondition;
  n: number;
  field: FilterableField | undefined;
  schema: Pick<SchemaDoc, "fields"> | undefined;
  onChange: (d: DraftCondition) => void;
}) {
  const { DatePicker } = useNativeUiKit();
  const { t } = useI18n();
  const c = useUdcTheme().colors;
  if (NULLARY_OPS.includes(d.op)) return null;
  const widget = f?.widget ?? "text";
  const label = t("APP", "FILTER_VALUE");

  if (widget === "bool") {
    const v = d.value === "true" || d.value === "false" ? d.value : "";
    return (
      <View style={v === "" ? [styles.missingBox, { borderColor: c.semWarning }] : styles.boolBox}>
        <Toggle
          label={label}
          value={v as "true" | "false"}
          tone={c.primary}
          onChange={(value) => onChange({ ...d, value })}
          options={[
            { value: "true", label: t("APP", "YES"), testID: `fb-value-${n}-yes` },
            { value: "false", label: t("APP", "NO"), testID: `fb-value-${n}-no` },
          ]}
        />
      </View>
    );
  }
  if (isChoice(f) && LIST_OPS.includes(d.op)) {
    const def = schema?.fields[d.field];
    const lookup = lookupOf(def);
    return lookup ? (
      <LookupPick
        def={def as FieldDef}
        lookup={lookup}
        value={d.values}
        onChange={(values) => onChange({ ...d, values })}
        testID={`fb-value-${n}`}
        label={label}
      />
    ) : (
      <EnumPick
        options={def?.values ?? []}
        value={d.values}
        onChange={(values) => onChange({ ...d, values })}
        testID={`fb-value-${n}`}
        label={label}
      />
    );
  }
  const list = LIST_OPS.includes(d.op);
  const one = (key: "value" | "value2", testID: string, name: string) =>
    widget === "date" && !list ? (
      <View
        style={
          d[key].trim() === "" ? [styles.missingBox, { borderColor: c.semWarning }] : undefined
        }
      >
        <DatePicker
          testID={testID}
          label={name}
          value={parseIsoText(d[key], "date", null)}
          onChange={(date) => onChange({ ...d, [key]: date ? isoText(date, "date") : "" })}
        />
      </View>
    ) : (
      <ValueInput
        testID={testID}
        label={name}
        placeholder={list ? t("APP", "FILTER_LIST_HINT") : name}
        numeric={widget === "number" && !list}
        value={d[key]}
        onChange={(text) => onChange({ ...d, [key]: text })}
      />
    );
  if (d.op === "between") {
    return (
      <View style={styles.between}>
        <View style={styles.betweenEnd}>{one("value", `fb-value-${n}`, t("APP", "MIN"))}</View>
        <Text style={[styles.betweenAnd, { color: c.mutedForeground }]}>{t("APP", "AND")}</Text>
        <View style={styles.betweenEnd}>{one("value2", `fb-value2-${n}`, t("APP", "MAX"))}</View>
      </View>
    );
  }
  return one("value", `fb-value-${n}`, label);
}

function ConditionCard({ d, depth, ctx }: { d: DraftCondition; depth: number; ctx: Ctx }) {
  const { Picker, IconButton } = useNativeUiKit();
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const [pick, setPick] = useState<null | "field" | "op">(null);
  const n = ctx.condIndex.get(d.id) ?? 0;
  const f = ctx.fields.find((x) => x.field === d.field);
  const set = (next: DraftCondition) => ctx.edit((r) => replaceNode(r, d.id, () => next));
  const boolOnly = f?.widget === "bool" && d.op === "eq";
  const ops = opChoices(f);
  const opText = opLabel(t, d.op, d.neg, f?.widget);
  return (
    <View
      testID={`fb-row-${n}`}
      style={[
        styles.cond,
        { borderColor: c.border, backgroundColor: c.surface, borderRadius: theme.radius },
      ]}
    >
      <View style={styles.condHead}>
        <View style={styles.grow}>
          <SelectButton
            testID={`fb-field-${n}`}
            label={t("APP", "FILTER_FIELD")}
            text={d.field ? ctx.words.name(d.field) : null}
            placeholder={t("APP", "FILTER_FIELD")}
            onPress={() => setPick("field")}
          />
        </View>
        <IconButton
          testID={`fb-menu-row-${n}`}
          icon={EllipsisIcon}
          variant="ghost"
          label={`${t("APP", "FILTER_FIELD")} ${n + 1}: ${t("APP", "REMOVE")} / ${t("APP", "FILTER_MAKE_GROUP")}`}
          onPress={() => ctx.menu({ id: d.id, kind: "cond", depth })}
        />
      </View>
      {boolOnly ? null : (
        <SelectButton
          testID={`fb-op-${n}`}
          label={t("APP", "FILTER_OP")}
          text={opText}
          placeholder={t("APP", "FILTER_OP")}
          onPress={() => setPick("op")}
        />
      )}
      <ValueCell d={d} n={n} field={f} schema={ctx.schema} onChange={set} />
      <Picker
        testID={`fb-field-${n}-picker`}
        open={pick === "field"}
        onClose={() => setPick(null)}
        title={t("APP", "FILTER_FIELD")}
        options={ctx.fields.map((x) => ({ value: x.field, label: ctx.words.name(x.field) }))}
        value={d.field}
        onSelect={(field: string) => field !== d.field && set(withField(d, field, ctx.fields))}
      />
      <Picker
        testID={`fb-op-${n}-picker`}
        open={pick === "op"}
        onClose={() => setPick(null)}
        title={t("APP", "FILTER_OP")}
        searchable={false}
        options={ops.map((o) => ({ value: o.key, label: opLabel(t, o.op, o.neg, f?.widget) }))}
        value={opKey(d.op, d.neg)}
        onSelect={(key: string) => set(withOp(d, key))}
      />
    </View>
  );
}

function GroupCard({
  g,
  depth,
  width,
  ctx,
}: {
  g: DraftGroup;
  depth: number;
  width: number;
  ctx: Ctx;
}) {
  const { IconButton } = useNativeUiKit();
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const tone = useTone();
  const isRoot = g.id === ctx.root.id;
  const n = isRoot ? "root" : String(ctx.groupIndex.get(g.id) ?? 0);
  const testId = isRoot ? "fb-root" : `fb-group-${n}`;
  const lit = ctx.highlight === g.id;
  const pad = groupPadding(width);
  const accent = g.not ? c.semDanger : tone(g.mode);
  return (
    <View
      testID={testId}
      accessibilityLabel={`${t("APP", "FILTER_ROWS_THAT")} ${t("APP", g.not ? "FILTER_NOT_MATCH" : "FILTER_MATCH")} ${t("APP", g.mode === "and" ? "FILTER_ALL" : "FILTER_ANY")}`}
      style={[
        styles.group,
        {
          borderColor: lit ? c.ring : g.not ? c.semDanger : c.borderStrong,
          borderStyle: g.not ? "dashed" : "solid",
          borderWidth: lit ? 2 : GROUP_BORDER,
          borderLeftWidth: GROUP_BORDER_LEFT,
          borderLeftColor: accent,
          backgroundColor: g.not ? c.semDangerBg : c.muted,
          borderRadius: theme.radius * 1.25,
          paddingLeft: pad,
          paddingRight: pad,
        },
      ]}
    >
      <Pressable
        testID={`${testId}-head`}
        accessibilityRole="button"
        accessibilityLabel={t("APP", "FILTER_READS_AS")}
        accessibilityState={{ selected: lit }}
        onPress={() => ctx.point(g.id)}
        style={styles.groupHead}
      >
        <View style={styles.switches}>
          <GroupSwitches
            g={g}
            testId={testId}
            onPatch={(p) =>
              ctx.edit((r) =>
                isRoot
                  ? { ...r, ...p }
                  : replaceNode(r, g.id, (x) => ({ ...x, ...p }) as DraftGroup),
              )
            }
          />
        </View>
        {isRoot ? null : (
          <IconButton
            testID={`fb-menu-group-${n}`}
            icon={EllipsisIcon}
            variant="ghost"
            label={`${t("APP", "FILTER_UNGROUP")} / ${t("APP", "FILTER_REMOVE_GROUP")}`}
            onPress={() => ctx.menu({ id: g.id, kind: "group", depth })}
          />
        )}
      </Pressable>
      <GroupBody g={g} depth={isRoot ? 0 : depth + 1} width={groupInner(width)} ctx={ctx} />
    </View>
  );
}

function GroupBody({
  g,
  depth,
  width,
  ctx,
}: {
  g: DraftGroup;
  depth: number;
  width: number;
  ctx: Ctx;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const isRoot = g.id === ctx.root.id;
  const n = isRoot ? "root" : String(ctx.groupIndex.get(g.id) ?? 0);
  return (
    <View style={styles.members}>
      {isRoot && g.children.length === 0 ? (
        <Text
          testID="fb-empty"
          accessibilityLabel={t("APP", "FILTER_EMPTY")}
          style={[styles.empty, { color: c.mutedForeground }]}
        >
          {t("APP", "FILTER_EMPTY")}
        </Text>
      ) : null}
      {g.children.map((k, i) => (
        <View key={k.id} style={styles.member}>
          <Lead parent={g} index={i} />
          {k.kind === "cond" ? (
            <ConditionCard d={k} depth={depth} ctx={ctx} />
          ) : (
            <GroupCard g={k} depth={depth} width={width} ctx={ctx} />
          )}
        </View>
      ))}
      <View style={styles.adders}>
        <AddButton
          testID={isRoot ? "fb-add" : `fb-add-${n}`}
          label={t("APP", "FILTER_ADD")}
          onPress={() => ctx.edit((r) => addCondition(r, g.id, ctx.fields))}
        />
        {depth < ctx.maxDepth ? (
          <AddButton
            testID={isRoot ? "fb-add-group" : `fb-add-group-${n}`}
            label={`${t("APP", "FILTER_ADD_GROUP")} ( … )`}
            onPress={() => ctx.edit((r) => addGroup(r, g.id, ctx.fields))}
          />
        ) : null}
      </View>
    </View>
  );
}

function AddButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.add,
        { backgroundColor: pressed ? c.hover : "transparent", borderRadius: theme.radius },
      ]}
    >
      <PlusIcon size={16} color={c.primary} />
      <Text style={[styles.addText, { color: c.primary, fontFamily: fontFamilyOf(theme, "sans") }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The filter builder as a pushed screen: groups (match / do not match, all / any), conditions
 * stacked field / operator / value, "⋯" actions, the text mode, and the footer.
 */
export function FilterBuilderScreen({
  open,
  onClose,
  fields,
  tree,
  onApply,
  fieldLabel,
  schema,
  maxDepth = Number.POSITIVE_INFINITY,
  countMatches,
  textMode = true,
}: FilterBuilderScreenProps) {
  const { Button, Menu, Segmented } = useNativeUiKit();
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const theme = useUdcTheme();
  const c = theme.colors;
  const [draft, setDraft] = useState<DraftGroup>(() => treeToDraft(tree, fields));
  const [view, setView] = useState<"builder" | "text">("builder");
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [place, setPlace] = useState({ caret: 0, tick: 0 });
  const [highlight, setHighlight] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  // While the keyboard is up in the text mode, the sentence steps aside for the text and its
  // error (the text says the same).
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // The body's measured width; the window's until it is measured.
  const win = useWindowDimensions();
  // A page sheet on iOS sits below the status bar by itself; Android draws edge to edge.
  const insets = useScreenInsets();
  const sheetKeyboard = useSheetKeyboardOffset();
  const top = Platform.OS === "ios" ? 0 : insets.top;
  const [measured, setWidth] = useState(0);
  const width = measured || win.width;
  const name = useCallback((f: string) => fieldName(f, fields, fieldLabel), [fields, fieldLabel]);
  const words = useMemo<FilterWords>(() => ({ fields, name, schema }), [fields, name, schema]);
  const tf = useMemo(() => textFields(fields, schema, name), [fields, schema, name]);
  const on = textMode ? view : "builder";
  const parsed = useMemo<FilterTextResult>(
    () => (on === "text" ? parseFilterText(text, tf) : { ok: true, tree: null }),
    [on, text, tf],
  );
  const broken = on === "text" && !parsed.ok;
  const sugg = useSuggestions(on === "text" ? text : "", caret, tf);

  // Each opening starts from what is applied.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only an opening resets the draft.
  useEffect(() => {
    if (!open) return;
    setDraft(treeToDraft(tree, fields));
    const s = formatFilterText(normalizeFilter(tree), tf);
    setText(s);
    setCaret(s.length);
    setHighlight(null);
    setMenu(null);
  }, [open]);

  const onText = (next: string) => {
    setText(next);
    // Typed at the end, the caret stays there; elsewhere the platform reports where it is.
    if (caret >= text.length) setCaret(next.length);
    const r = parseFilterText(next, tf);
    if (r.ok) setDraft(treeToDraft(r.tree, fields));
  };

  const take = (item: string) => {
    const next = insertSuggestion(text, caret, sugg, item);
    onText(next.text);
    setCaret(next.caret);
    setPlace((p) => ({ caret: next.caret, tick: p.tick + 1 }));
  };

  const switchView = (v: "builder" | "text") => {
    if (v === view) return;
    if (v === "text") {
      const s = formatFilterText(draftToTree(draft, fields), tf);
      setText(s);
      setCaret(s.length);
    } else if (broken) return;
    setView(v);
  };

  const apply = () => {
    if (broken) return;
    onApply(draftToTree(draft, fields));
    onClose();
  };

  const edit = useCallback((fn: (r: DraftGroup) => DraftGroup) => setDraft((r) => fn(r)), []);
  const { condIndex, groupIndex } = useMemo(() => indexDraft(draft), [draft]);
  const ctx: Ctx = {
    fields,
    words,
    schema,
    maxDepth,
    condIndex,
    groupIndex,
    edit,
    root: draft,
    highlight,
    point: (id) => setHighlight((h) => (h === id ? null : id)),
    menu: setMenu,
  };
  const unfinished = on === "builder" ? unfinishedCount(draft, fields) : 0;
  const applied = draftToTree(draft, fields);
  const matches = useFilterMatchCount({
    enabled: open && !broken,
    draft: applied,
    countMatches,
  });
  const counting = Boolean(countMatches);
  const tokens = useNodeTokens(draft, words, { top: true });
  const fmt = (v: number) => new Intl.NumberFormat(intlLocale).format(v);

  const menuItems: MenuItem[] = [];
  if (menu?.kind === "cond") {
    if (menu.depth < maxDepth) {
      menuItems.push({
        key: "wrap",
        label: t("APP", "FILTER_MAKE_GROUP"),
        icon: ParenthesesIcon,
        onPress: () => edit((r) => wrapInGroup(r, menu.id, fields)),
      });
    }
    menuItems.push({
      key: "remove",
      label: t("APP", "REMOVE"),
      icon: Trash2Icon,
      destructive: true,
      onPress: () => edit((r) => removeNode(r, menu.id)),
    });
  } else if (menu?.kind === "group") {
    menuItems.push(
      {
        key: "ungroup",
        label: t("APP", "FILTER_UNGROUP"),
        icon: UngroupIcon,
        onPress: () => {
          setHighlight(null);
          edit((r) => ungroup(r, menu.id));
        },
      },
      {
        key: "remove",
        label: t("APP", "FILTER_REMOVE_GROUP"),
        icon: Trash2Icon,
        destructive: true,
        onPress: () => {
          setHighlight(null);
          edit((r) => removeNode(r, menu.id));
        },
      },
    );
  }

  // Sibling texts, not nested ones: a nested text's test id does not reach the platform.
  const counted = counting && matches?.count != null;
  const matchText = counted
    ? matches.total != null
      ? t("APP", "FILTER_MATCH_COUNT", {
          count: fmt(matches.count as number),
          total: fmt(matches.total),
        })
      : t("APP", "FILTER_MATCH_COUNT_ONLY", { count: fmt(matches.count as number) })
    : "";
  const unfinishedText = unfinished
    ? t("APP", unfinished === 1 ? "FILTER_UNFINISHED_ONE" : "FILTER_UNFINISHED_MANY", {
        n: unfinished,
      })
    : "";
  // Sibling texts with labels: on Android a text's test id reaches the platform only so.
  const brokenText = t("APP", "FILTER_TEXT_BROKEN");
  const status = broken ? (
    <Text
      testID="fb-broken"
      accessibilityLabel={brokenText}
      style={[styles.status, { color: c.semWarning }]}
    >
      {brokenText}
    </Text>
  ) : (
    <>
      {counted ? (
        <Text
          testID="fb-match-count"
          accessibilityLabel={matchText}
          style={[styles.status, { color: c.mutedForeground }]}
        >
          {unfinished ? `${matchText} ·` : matchText}
        </Text>
      ) : null}
      {unfinished ? (
        <Text
          testID="fb-unfinished"
          accessibilityLabel={unfinishedText}
          style={[styles.status, { color: c.semWarning }]}
        >
          {unfinishedText}
        </Text>
      ) : null}
    </>
  );

  return (
    <Modal
      visible={open}
      animationType="slide"
      onRequestClose={onClose}
      {...(Platform.OS === "ios" ? { presentationStyle: "pageSheet" as const } : {})}
    >
      <KeyboardAvoidingView
        behavior="padding"
        // On iOS a page sheet starts below the status bar: lifted by its top as well.
        {...sheetKeyboard}
        style={[styles.screen, { backgroundColor: c.background }]}
      >
        <View testID="fb-screen" style={[styles.screen, { paddingTop: top }]}>
          <View style={[styles.header, { borderBottomColor: c.border }]}>
            <View style={styles.headerSide}>
              <Button testID="fb-cancel" variant="ghost" label={kt("CANCEL")} onPress={onClose} />
            </View>
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {t("APP", "FILTER")}
            </Text>
            <View style={styles.headerSide} />
          </View>
          {textMode ? (
            <View style={styles.modeBar}>
              <Segmented
                testID="fb-mode"
                label={t("APP", "FILTER_EDIT_AS")}
                value={view}
                onChange={(v) => switchView(v as "builder" | "text")}
                options={[
                  { value: "builder", label: t("APP", "FILTER_BUILDER"), disabled: broken },
                  { value: "text", label: t("APP", "FILTER_TEXT") },
                ]}
              />
              {broken ? (
                <Text
                  testID="fb-fix-first"
                  accessibilityLabel={t("APP", "FILTER_TEXT_FIX_FIRST")}
                  style={[styles.fixFirst, { color: c.semWarning }]}
                >
                  {t("APP", "FILTER_TEXT_FIX_FIRST")}
                </Text>
              ) : null}
            </View>
          ) : null}
          <ScrollView
            testID="fb-body"
            style={styles.grow}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          >
            {on === "text" ? (
              <FilterTextMode
                text={text}
                onText={onText}
                onCaret={setCaret}
                place={place}
                result={parsed}
              />
            ) : (
              <GroupCard g={draft} depth={0} width={width - 2 * BODY_PAD} ctx={ctx} />
            )}
          </ScrollView>
          {on === "text" ? <SuggestionChips items={sugg.items} onTake={take} /> : null}
          <View
            style={[
              styles.footer,
              {
                borderTopColor: c.border,
                backgroundColor: c.surface,
                paddingBottom: 12 + insets.bottom,
              },
            ]}
          >
            {on === "text" && keyboard ? null : (
              <ScrollView style={styles.reads} testID="fb-reads">
                <Text style={[styles.readsAs, { color: c.mutedForeground }]}>
                  {t("APP", "FILTER_READS_AS").toLocaleUpperCase()}
                </Text>
                <Text
                  testID="fb-reads-expr"
                  style={[styles.sentence, { color: c.foreground, opacity: broken ? 0.45 : 1 }]}
                >
                  {saysSomething(draft, words) ? (
                    <WordTokens list={tokens} keywords highlight={highlight} />
                  ) : (
                    <Text style={{ color: c.mutedForeground }}>{t("APP", "FILTER_EVERY_ROW")}</Text>
                  )}
                </Text>
              </ScrollView>
            )}
            <View testID="fb-status" style={styles.statusRow}>
              {status}
            </View>
            <View style={styles.buttons}>
              <View style={styles.grow}>
                <Button
                  testID="fb-clear"
                  label={t("APP", "CLEAR")}
                  onPress={() => {
                    setDraft(treeToDraft(null, fields));
                    setText("");
                    setCaret(0);
                    setHighlight(null);
                  }}
                />
              </View>
              <View style={styles.grow}>
                <Button
                  testID="fb-apply"
                  variant="primary"
                  label={t("APP", "APPLY")}
                  disabled={broken}
                  onPress={apply}
                />
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
      <Menu testID="fb-menu" open={menu !== null} onClose={() => setMenu(null)} items={menuItems} />
    </Modal>
  );
}

/** The body's padding on each side, dp. */
const BODY_PAD = 12;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: { flex: 1, alignItems: "flex-start" },
  title: { fontSize: 18, fontWeight: "700", textAlign: "center" },
  modeBar: { paddingHorizontal: BODY_PAD, paddingTop: 10, gap: 4 },
  fixFirst: { fontSize: 12 },
  body: { padding: BODY_PAD, paddingBottom: 24 },
  group: { paddingTop: 6, paddingBottom: 6, gap: 6 },
  groupHead: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  switches: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 },
  members: { gap: 8 },
  member: { gap: 2 },
  lead: { fontSize: 13, paddingLeft: 2 },
  cond: { borderWidth: 1, padding: 8, gap: 6 },
  condHead: { flexDirection: "row", alignItems: "center", gap: 2 },
  empty: { fontSize: 14, textAlign: "center", paddingVertical: 8 },
  adders: { flexDirection: "row", flexWrap: "wrap", gap: 2 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 8,
  },
  addText: { fontSize: 14, fontWeight: "600" },
  between: { flexDirection: "row", alignItems: "center", gap: 6 },
  betweenEnd: { flex: 1, minWidth: 0 },
  betweenAnd: { fontSize: 13 },
  boolBox: { alignSelf: "stretch" },
  missingBox: { borderWidth: 1, borderStyle: "dashed", borderRadius: 8, padding: 1 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: BODY_PAD,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 6,
  },
  reads: { maxHeight: 96, flexGrow: 0 },
  readsAs: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  sentence: { fontSize: 14, lineHeight: 22 },
  status: { fontSize: 13 },
  statusRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 4 },
  buttons: { flexDirection: "row", gap: 8 },
});
