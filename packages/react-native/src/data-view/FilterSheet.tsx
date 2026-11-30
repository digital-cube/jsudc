// The quick-filter sheet (spec 2026-11-30 §5.1): one control per `filters[]` entry of the view —
// `select` a checklist (a search field above eight options), `range` two sliders over `min` /
// `max` / `step` and two number fields, `bool` Any / Yes / No. The sheet edits a draft; "Clear"
// empties it, the apply button applies it and says how many rows it would leave when the source
// counts. A `select` over a lookup field lists the target's rows by label (and their
// `extra_fields` as a second line), stored by key; a target of more than 50 rows is searched by
// label on the server.
import {
  type FilterChipConfig,
  type FilterNode,
  type LookupDef,
  lookupOf,
  type SchemaDoc,
} from "@jsudc/core";
import {
  type ChipState,
  type ChipValue,
  LOOKUP_OPTIONS_LIMIT,
  lookupExtras,
  lookupLabel,
  useLookupOptions,
  useUdcClient,
  useUdcLookup,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { boundOf, chipSummary, selectOptions, withChip } from "./chips.js";

/** Options above which a select section gets its search field (the web's popover: eight). */
export const OPTIONS_SEARCH_AFTER = 8;

type RangeText = { lo: string; hi: string };

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  configs: readonly FilterChipConfig[];
  /** The applied chips: the draft starts from them each time the sheet opens. */
  chips: ChipState;
  onApply: (next: ChipState) => void;
  label: (cfg: FilterChipConfig) => string;
  /** The field whose section opens expanded (the chip that was tapped). */
  focus?: string | null | undefined;
  /** Count the rows a draft would leave (the apply button says it); absent: no count. */
  count?: DraftCount | undefined;
  /** The collection's schema: a `select` on a lookup field lists the target's rows. */
  schema?: Pick<SchemaDoc, "fields"> | undefined;
  /** "Advanced": the sheet closes for the filter builder (absent: no such row). */
  onAdvanced?: (() => void) | undefined;
}

/**
 * How the sheet counts a draft: the collection, the draft composed into the list's filter, and
 * the search the source answers (`ListRequest.search`).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export interface DraftCount {
  collection: string;
  compose: (draft: ChipState) => FilterNode | undefined;
  search?: string | undefined;
}

/**
 * The rows `draft` would leave, asked 250 ms after it settles with one `limit: 1` list: a
 * number, `null` while asking, `undefined` when there is nothing to count.
 */
export function useDraftCount(
  count: DraftCount | undefined,
  draft: ChipState,
  enabled: boolean,
): number | null | undefined {
  const client = useUdcClient();
  const key = JSON.stringify(draft);
  const [settled, setSettled] = useState(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), 250);
    return () => clearTimeout(timer);
  }, [key]);
  const filter = count?.compose(JSON.parse(settled) as ChipState);
  const search = count?.search;
  const q = useQuery({
    queryKey: ["udc-native", "draft-count", count?.collection, filter ?? null, search ?? null],
    queryFn: ({ signal }) =>
      client
        .list(
          {
            collection: count?.collection ?? "",
            ...(filter ? { filter } : {}),
            ...(search === undefined ? {} : { search }),
            page: { limit: 1 },
          },
          { signal },
        )
        .then((r) => r.total ?? null),
    enabled: enabled && count !== undefined,
    staleTime: 10_000,
  });
  if (!count) return undefined;
  if (q.isError) return undefined;
  return q.data === undefined ? null : (q.data ?? undefined);
}

/** `rt` as a range chip's value; `null` when both ends are blank. */
function rangeValue(rt: RangeText | undefined): ChipValue | null {
  if (!rt) return null;
  const min = boundOf(rt.lo);
  const max = boundOf(rt.hi);
  return min === null && max === null ? null : { kind: "range", min, max };
}

/**
 * The quick filters as a bottom sheet.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FilterSheet(props: FilterSheetProps) {
  const { open, onClose, configs, chips, onApply, label, focus } = props;
  const { Sheet, Button } = useNativeUiKit();
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const [draft, setDraft] = useState<ChipState>(chips);
  const [ranges, setRanges] = useState<Record<string, RangeText>>({});
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  // Each opening starts from what is applied; a set or focused select opens expanded.
  useEffect(() => {
    if (!open) return;
    setDraft(chips);
    const rs: Record<string, RangeText> = {};
    for (const cfg of configs) {
      const v = chips[cfg.field];
      if (cfg.kind === "range") {
        const r = v?.kind === "range" ? v : undefined;
        rs[cfg.field] = {
          lo: r?.min == null ? "" : String(r.min),
          hi: r?.max == null ? "" : String(r.max),
        };
      }
    }
    setRanges(rs);
    setExpanded(
      new Set(
        configs
          .filter((c) => c.kind === "select" && (c.field === focus || chips[c.field]))
          .map((c) => c.field),
      ),
    );
  }, [open, chips, configs, focus]);

  // The draft with the range texts read as numbers.
  const composed = useMemo(() => {
    let out = draft;
    for (const cfg of configs) {
      if (cfg.kind === "range") out = withChip(out, cfg.field, rangeValue(ranges[cfg.field]));
    }
    return out;
  }, [draft, ranges, configs]);
  const count = useDraftCount(props.count, composed, open);
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);

  const set = (field: string, v: ChipValue | null) => setDraft((d) => withChip(d, field, v));
  const apply = () => {
    onApply(composed);
    onClose();
  };
  const clear = () => {
    setDraft({});
    setRanges(Object.fromEntries(Object.keys(ranges).map((k) => [k, { lo: "", hi: "" }])));
  };

  return (
    <Sheet
      testID="filter-sheet"
      open={open}
      onClose={onClose}
      title={kt("FILTERS")}
      footer={
        <View style={styles.footer}>
          <View style={styles.footerButton}>
            <Button testID="chip-clear-all" label={t("APP", "CLEAR")} onPress={clear} />
          </View>
          <View style={styles.footerButton}>
            <Button
              testID="chip-apply"
              variant="primary"
              label={
                typeof count === "number" ? kt("SHOW_RESULTS", { count: fmt(count) }) : kt("SHOW")
              }
              loading={count === null}
              onPress={apply}
            />
          </View>
        </View>
      }
    >
      {props.onAdvanced ? (
        <AdvancedRow
          onPress={() => {
            const go = props.onAdvanced;
            onClose();
            go?.();
          }}
        />
      ) : null}
      {configs.map((cfg) => {
        const v = draft[cfg.field];
        const value = v && v.kind === cfg.kind ? v : undefined;
        if (cfg.kind === "select") {
          const isOpen = expanded.has(cfg.field);
          const lookup = lookupOf(props.schema?.fields[cfg.field]);
          const common = {
            cfg,
            label: label(cfg),
            selected: value?.kind === "select" ? value.values : [],
            open: isOpen,
            onToggleOpen: () =>
              setExpanded((s) => {
                const next = new Set(s);
                if (next.has(cfg.field)) next.delete(cfg.field);
                else next.add(cfg.field);
                return next;
              }),
            onChange: (values: string[]) => set(cfg.field, { kind: "select", values }),
          };
          return lookup ? (
            <LookupSelectSection key={cfg.field} {...common} lookup={lookup} />
          ) : (
            <SelectSection
              key={cfg.field}
              {...common}
              summary={chipSummary(value, fmt, { yes: t("APP", "YES"), no: t("APP", "NO") })}
            />
          );
        }
        if (cfg.kind === "range") {
          return (
            <RangeSection
              key={cfg.field}
              cfg={cfg}
              label={label(cfg)}
              text={ranges[cfg.field] ?? { lo: "", hi: "" }}
              onChange={(rt) => setRanges((r) => ({ ...r, [cfg.field]: rt }))}
            />
          );
        }
        return (
          <BoolSection
            key={cfg.field}
            cfg={cfg}
            label={label(cfg)}
            value={value?.kind === "bool" ? value.value : null}
            onChange={(b) => set(cfg.field, b === null ? null : { kind: "bool", value: b })}
          />
        );
      })}
    </Sheet>
  );
}

/** The row that leaves the sheet for the filter builder (groups, negation, text). */
function AdvancedRow({ onPress }: { onPress: () => void }) {
  const kt = useKitT();
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <Pressable
      testID="filter-advanced"
      accessibilityRole="button"
      accessibilityLabel={kt("ADVANCED_FILTER")}
      accessibilityHint={kt("ADVANCED_FILTER_HINT")}
      onPress={onPress}
      style={({ pressed }) => [
        styles.selectHead,
        {
          borderColor: c.border,
          borderRadius: theme.radius,
          backgroundColor: pressed ? c.hover : "transparent",
        },
      ]}
    >
      <View style={styles.selectHeadText}>
        <Text style={[styles.selectValue, { color: c.primary, fontWeight: "600" }]}>
          {kt("ADVANCED_FILTER")}
        </Text>
        <Text style={[styles.optionNote, { color: c.mutedForeground, paddingVertical: 0 }]}>
          {kt("ADVANCED_FILTER_HINT")}
        </Text>
      </View>
      <ChevronRightIcon size={18} color={c.mutedForeground} />
    </Pressable>
  );
}

function SectionLabel({ children }: { children: string }) {
  const theme = useUdcTheme();
  return (
    <Text
      style={[
        styles.sectionLabel,
        { color: theme.colors.mutedForeground, fontFamily: fontFamilyOf(theme, "sans") },
      ]}
    >
      {children}
    </Text>
  );
}

function SelectSection({
  cfg,
  label,
  summary,
  selected,
  open,
  onToggleOpen,
  onChange,
}: {
  cfg: FilterChipConfig;
  label: string;
  summary: string | null;
  selected: readonly string[];
  open: boolean;
  onToggleOpen: () => void;
  onChange: (values: string[]) => void;
}) {
  const { Checkbox, TextField } = useNativeUiKit();
  const { t } = useI18n();
  const [needle, setNeedle] = useState("");
  const all = cfg.options ?? [];
  const shown = selectOptions(cfg, needle);
  const toggle = (o: string) =>
    onChange(selected.includes(o) ? selected.filter((s) => s !== o) : [...selected, o]);
  return (
    <View testID={`filter-section-${cfg.field}`} style={styles.section}>
      <SelectHead
        field={cfg.field}
        label={label}
        summary={summary}
        open={open}
        onToggleOpen={onToggleOpen}
      />
      {open ? (
        <View style={styles.options}>
          {all.length > OPTIONS_SEARCH_AFTER ? (
            <TextField
              testID={`chip-search-${cfg.field}`}
              search
              clearable
              value={needle}
              onChangeText={setNeedle}
              placeholder={t("APP", "OPTIONS_FILTER")}
              accessibilityLabel={t("APP", "OPTIONS_FILTER")}
            />
          ) : null}
          {shown.map((o) => (
            <Checkbox
              key={o}
              testID={`chip-option-${o}`}
              label={o}
              checked={selected.includes(o)}
              onChange={() => toggle(o)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A select section's head: the label, what is chosen ("Any" when nothing), the chevron. */
function SelectHead({
  field,
  label,
  summary,
  open,
  onToggleOpen,
}: {
  field: string;
  label: string;
  summary: string | null;
  open: boolean;
  onToggleOpen: () => void;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  return (
    <Pressable
      testID={`filter-toggle-${field}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: open }}
      onPress={onToggleOpen}
      style={[styles.selectHead, { borderColor: c.border, borderRadius: theme.radius }]}
    >
      <View style={styles.selectHeadText}>
        <Text style={[styles.sectionLabel, { color: c.mutedForeground, marginBottom: 0 }]}>
          {label}
        </Text>
        <Text
          testID={`filter-summary-${field}`}
          numberOfLines={1}
          style={[styles.selectValue, { color: summary ? c.foreground : c.mutedForeground }]}
        >
          {summary ?? t("APP", "ANY")}
        </Text>
      </View>
      <Chevron size={18} color={c.mutedForeground} />
    </Pressable>
  );
}

/** How long the server search of a lookup section waits for the typing to stop, ms. */
const LOOKUP_SEARCH_DEBOUNCE_MS = 300;

/**
 * What a lookup chip says after its label: the names of the chosen keys (`Ana`, `Ana +2`), the
 * key itself until its name arrives; `null` when nothing is chosen.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useLookupChipSummary(
  lookup: LookupDef | undefined,
  keys: readonly string[],
): string | null {
  const picked = useUdcLookup(lookup ?? { collection: "", label_field: "" }, keys, {
    enabled: lookup !== undefined && keys.length > 0,
  });
  if (keys.length === 0) return null;
  const name = (k: string) => (lookup ? lookupLabel(picked.row(k), lookup) : undefined) ?? k;
  const first = name(keys[0] as string);
  return keys.length === 1 ? first : `${first} +${keys.length - 1}`;
}

/**
 * A `select` over a lookup field: the target's rows by `label_field`, stored by key, each with
 * its `extra_fields` as a second line. Up to `LOOKUP_OPTIONS_LIMIT` rows are listed as they are;
 * a larger target gets a search field that asks the server (`contains` on `label_field`).
 */
function LookupSelectSection({
  cfg,
  lookup,
  label,
  selected,
  open,
  onToggleOpen,
  onChange,
}: {
  cfg: FilterChipConfig;
  lookup: LookupDef;
  label: string;
  selected: readonly string[];
  open: boolean;
  onToggleOpen: () => void;
  onChange: (values: string[]) => void;
}) {
  const { Checkbox, TextField, Spinner } = useNativeUiKit();
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const [typed, setTyped] = useState("");
  const [needle, setNeedle] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setNeedle(typed.trim()), LOOKUP_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const all = useLookupOptions(lookup, "", { enabled: open });
  const searchable = (all.total ?? 0) > LOOKUP_OPTIONS_LIMIT;
  const found = useLookupOptions(lookup, needle, {
    enabled: open && searchable && needle !== "",
  });
  const shown = searchable && needle ? found : all;
  const summary = useLookupChipSummary(lookup, selected);
  const toggle = (k: string) =>
    onChange(selected.includes(k) ? selected.filter((s) => s !== k) : [...selected, k]);
  return (
    <View testID={`filter-section-${cfg.field}`} style={styles.section}>
      <SelectHead
        field={cfg.field}
        label={label}
        summary={summary}
        open={open}
        onToggleOpen={onToggleOpen}
      />
      {open ? (
        <View testID={`chip-panel-${cfg.field}`} style={styles.options}>
          {searchable ? (
            <TextField
              testID={`chip-search-${cfg.field}`}
              search
              clearable
              value={typed}
              onChangeText={setTyped}
              placeholder={t("APP", "LOOKUP_SEARCH")}
              accessibilityLabel={t("APP", "LOOKUP_SEARCH")}
            />
          ) : null}
          {shown.isLoading ? (
            <View style={styles.optionsSpinner}>
              <Spinner />
            </View>
          ) : (
            shown.options.map((o) => {
              const extras = lookupExtras(o.row, lookup)?.split("\n").join(" · ");
              return (
                <View key={o.key}>
                  <Checkbox
                    testID={`chip-option-${o.key}`}
                    label={o.label}
                    checked={selected.includes(o.key)}
                    onChange={() => toggle(o.key)}
                  />
                  {extras ? (
                    <Text
                      testID={`chip-option-extras-${o.key}`}
                      numberOfLines={1}
                      style={[styles.optionExtras, { color: c.mutedForeground }]}
                    >
                      {extras}
                    </Text>
                  ) : null}
                </View>
              );
            })
          )}
          {!shown.isLoading && shown.options.length === 0 ? (
            <Text style={[styles.optionNote, { color: c.mutedForeground }]}>
              {t("APP", "LOOKUP_NO_MATCH")}
            </Text>
          ) : null}
          {searchable && !needle ? (
            <Text
              testID={`chip-more-${cfg.field}`}
              style={[styles.optionNote, { color: c.mutedForeground }]}
            >
              {t("APP", "LOOKUP_MORE", { n: (all.total ?? 0) - all.options.length })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function RangeSection({
  cfg,
  label,
  text,
  onChange,
}: {
  cfg: FilterChipConfig;
  label: string;
  text: RangeText;
  onChange: (rt: RangeText) => void;
}) {
  const { Slider, TextField } = useNativeUiKit();
  const { t } = useI18n();
  const lo = boundOf(text.lo);
  const hi = boundOf(text.hi);
  const bounded = cfg.min !== undefined && cfg.max !== undefined && cfg.max > cfg.min;
  const step = cfg.step ?? 1;
  return (
    <View testID={`filter-section-${cfg.field}`} style={styles.section}>
      <SectionLabel>{label}</SectionLabel>
      {bounded ? (
        <View style={styles.sliders}>
          <Slider
            testID={`chip-slider-min-${cfg.field}`}
            label={`${label} ${t("APP", "MIN")}`}
            minimumValue={cfg.min as number}
            maximumValue={cfg.max as number}
            step={step}
            value={lo ?? (cfg.min as number)}
            onValueChange={(n) => {
              const v = Math.min(n, hi ?? (cfg.max as number));
              onChange({ ...text, lo: v === cfg.min ? "" : String(v) });
            }}
          />
          <Slider
            testID={`chip-slider-max-${cfg.field}`}
            label={`${label} ${t("APP", "MAX")}`}
            minimumValue={cfg.min as number}
            maximumValue={cfg.max as number}
            step={step}
            value={hi ?? (cfg.max as number)}
            onValueChange={(n) => {
              const v = Math.max(n, lo ?? (cfg.min as number));
              onChange({ ...text, hi: v === cfg.max ? "" : String(v) });
            }}
          />
        </View>
      ) : null}
      <View style={styles.rangeFields}>
        <View style={styles.rangeField}>
          <TextField
            testID={`chip-min-${cfg.field}`}
            keyboardType="numeric"
            value={text.lo}
            onChangeText={(s) => onChange({ ...text, lo: s })}
            placeholder={cfg.min === undefined ? t("APP", "MIN") : String(cfg.min)}
            accessibilityLabel={t("APP", "MIN")}
          />
        </View>
        <Text style={styles.dash}>–</Text>
        <View style={styles.rangeField}>
          <TextField
            testID={`chip-max-${cfg.field}`}
            keyboardType="numeric"
            value={text.hi}
            onChangeText={(s) => onChange({ ...text, hi: s })}
            placeholder={cfg.max === undefined ? t("APP", "MAX") : String(cfg.max)}
            accessibilityLabel={t("APP", "MAX")}
          />
        </View>
      </View>
    </View>
  );
}

function BoolSection({
  cfg,
  label,
  value,
  onChange,
}: {
  cfg: FilterChipConfig;
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
}) {
  const { Segmented } = useNativeUiKit();
  const { t } = useI18n();
  const current = value === null ? "any" : value ? "true" : "false";
  return (
    <View testID={`filter-section-${cfg.field}`} style={styles.section}>
      <SectionLabel>{label}</SectionLabel>
      <Segmented
        testID={`chip-bool-${cfg.field}`}
        label={label}
        value={current}
        options={[
          { value: "any", label: t("APP", "ANY") },
          { value: "true", label: t("APP", "YES") },
          { value: "false", label: t("APP", "NO") },
        ]}
        onChange={(v) => onChange(v === "any" ? null : v === "true")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flex: 1, flexDirection: "row", gap: 12 },
  footerButton: { flex: 1 },
  section: { marginBottom: 18 },
  sectionLabel: { fontSize: 13, fontWeight: "600", marginBottom: 6 },
  selectHead: {
    minHeight: MIN_TOUCH + 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectHeadText: { flex: 1, paddingVertical: 6 },
  selectValue: { fontSize: 15 },
  options: { marginTop: 6, gap: 2 },
  optionsSpinner: { height: 48, alignItems: "center", justifyContent: "center" },
  optionExtras: { fontSize: 12, marginLeft: 36, marginTop: -6, marginBottom: 4 },
  optionNote: { fontSize: 12, paddingVertical: 8 },
  sliders: { gap: 4, marginBottom: 8 },
  rangeFields: { flexDirection: "row", alignItems: "center", gap: 8 },
  rangeField: { flex: 1 },
  dash: { fontSize: 16 },
});
