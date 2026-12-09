import type { CalendarOptions, FieldDef, FilterNode, LookupDef, SchemaDoc } from "@jsudc/core";
import { lookupKeyOf } from "@jsudc/core";
import { useMemo, useRef } from "react";
import { lookupLabel } from "../lookup/label.js";
import { useLookupOptions } from "../lookup/options.js";
import { keyString, useUdcLookup } from "../lookup/useUdcLookup.js";
import { useUrlSearchParams } from "../url-state/UrlState.js";
import type { CalendarEvent } from "./model.js";

/*
 * The calendar's legend (`calendar_options.group_field`): one entry per value of an `enum` or a
 * `lookup` field, each a toggle. A hidden value is in the view's URL state (`?hide=`, once per
 * value), so a reload keeps it wherever the view keeps `preset` and `date`, and it is left out of
 * the `list`: an `in` on the field with the values still shown.
 */

export const HIDE_PARAM = "hide";

/** A value of `group_field`: `key` as the URL holds it, `raw` as the server stores it. */
export interface GroupValue {
  key: string;
  raw: unknown;
  label: string;
}

/** What the filter is built from. */
export interface GroupFilterInput {
  field: string;
  /** Every value the legend knows before a row is listed (an enum's, a lookup's targets). */
  domain: readonly GroupValue[];
  /** `domain` is every value the field can hold. */
  complete: boolean;
  hidden: readonly string[];
}

/**
 * The condition the legend adds to the window's filter, `undefined` when nothing is hidden. With
 * the whole domain known, `in` the values still shown; a lookup whose target is longer than the
 * legend lists gets `not_in` the hidden ones instead, so a value it never listed is not lost.
 * `null`: every value is hidden, there is nothing to ask the server.
 */
export function groupCondition(g: GroupFilterInput): FilterNode | undefined | null {
  if (g.hidden.length === 0) return undefined;
  const hidden = new Set(g.hidden);
  if (g.complete) {
    const shown = g.domain.filter((v) => !hidden.has(v.key)).map((v) => v.raw);
    return shown.length === 0 ? null : { field: g.field, op: "in", value: shown };
  }
  const raw = new Map(g.domain.map((v) => [v.key, v.raw]));
  return { field: g.field, op: "not_in", value: g.hidden.map((k) => raw.get(k) ?? k) };
}

/** `base` and the legend's condition, as one filter. */
export function withGroupCondition(
  base: FilterNode | undefined,
  cond: FilterNode | undefined,
): FilterNode | undefined {
  if (!cond) return base;
  return base ? { and: [base, cond] } : cond;
}

/** The `group_field` definition the legend can name, or `undefined` (no legend). */
export function groupFieldDef(
  opts: Pick<CalendarOptions, "group_field">,
  schema: SchemaDoc,
): { field: string; def: FieldDef } | undefined {
  const field = opts.group_field;
  const def = field ? schema.fields[field] : undefined;
  if (!field || !def || def.deleted) return undefined;
  if (def.type === "enum" || (def.type === "lookup" && def.lookup)) return { field, def };
  return undefined;
}

export interface CalendarGroups {
  field: string;
  lookup: LookupDef | undefined;
  domain: GroupValue[];
  complete: boolean;
  /** The domain is known: a lookup's targets have loaded. */
  ready: boolean;
  hidden: string[];
  /** The legend's part of the `list` filter; `null` when every value is hidden. */
  condition: FilterNode | undefined | null;
  toggle: (key: string) => void;
  showAll: () => void;
}

/** The legend's state, before the `list`: what is hidden and the condition it adds. */
export function useCalendarGroups(opts: CalendarOptions, schema: SchemaDoc): CalendarGroups | null {
  const grouped = groupFieldDef(opts, schema);
  const lookup = grouped?.def.type === "lookup" ? grouped.def.lookup : undefined;
  const [params, setParams] = useUrlSearchParams();
  const targets = useLookupOptions(lookup, "", { enabled: lookup !== undefined });
  const hiddenText = grouped ? params.getAll(HIDE_PARAM).join("\u0000") : "";
  // Keyed by the text: the params are a new object on every change of the address.
  const hidden = useMemo(
    () => (hiddenText ? [...new Set(hiddenText.split("\u0000"))] : []),
    [hiddenText],
  );
  const enumValues = grouped?.def.type === "enum" ? grouped.def.values : undefined;
  const domain = useMemo<GroupValue[]>(() => {
    if (enumValues) return enumValues.map((v) => ({ key: v, raw: v, label: v }));
    return targets.options.map((o) => ({ key: o.key, raw: o.raw, label: o.label }));
  }, [enumValues, targets.options]);
  if (!grouped) return null;
  const complete = enumValues
    ? true
    : // Every target listed: no more than one page of them.
      targets.total !== null && targets.total <= domain.length;
  const ready = enumValues !== undefined || !targets.isLoading;
  const field = grouped.field;
  const setHidden = (edit: (keys: string[]) => string[]) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        const keys = edit([...new Set(now.getAll(HIDE_PARAM))]);
        next.delete(HIDE_PARAM);
        for (const k of keys) next.append(HIDE_PARAM, k);
        return next;
      },
      { replace: true },
    );
  return {
    field,
    lookup,
    domain,
    complete,
    ready,
    hidden,
    condition: groupCondition({ field, domain, complete, hidden }),
    toggle: (key) =>
      setHidden((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key])),
    showAll: () => setHidden(() => []),
  };
}

export interface LegendEntry extends GroupValue {
  /** The swatch: a CSS colour (or a theme token the renderer resolves), `null` for the accent. */
  color: string | null;
  visible: boolean;
}

/**
 * The legend's entries: the domain, then a value seen in a row or hidden that the domain does not
 * hold (a lookup's target beyond the first page), labelled by the lookup. The swatch is
 * `color_map`'s when the group is the `color_field`, else the colour of the value's first event,
 * remembered while it is hidden (its events are no longer listed).
 */
export function useLegendEntries(
  groups: CalendarGroups | null,
  events: readonly Pick<CalendarEvent, "row" | "color">[],
  opts: Pick<CalendarOptions, "color_field" | "color_map">,
): LegendEntry[] {
  const seen = useRef(new Map<string, string>());
  const field = groups?.field;
  const extraKeys = useMemo(() => {
    if (!groups) return [];
    const known = new Set(groups.domain.map((v) => v.key));
    const out = new Set<string>();
    for (const e of events) {
      const v = e.row[groups.field];
      if (v !== null && v !== undefined && v !== "" && !known.has(keyString(v))) {
        out.add(keyString(v));
      }
    }
    for (const k of groups.hidden) if (!known.has(k)) out.add(k);
    return [...out];
  }, [groups, events]);
  const labels = useUdcLookup(groups?.lookup ?? "", extraKeys, {
    enabled: groups?.lookup !== undefined && extraKeys.length > 0,
  });
  if (!groups || field === undefined) return [];
  const byColorMap = opts.color_field === field;
  for (const e of events) {
    const v = e.row[field];
    if (v === null || v === undefined || !e.color) continue;
    const k = keyString(v);
    if (!seen.current.has(k)) seen.current.set(k, e.color);
  }
  // Recomputed each render: the first event of a value is today's first, not the first ever.
  const firstColor = new Map<string, string>();
  for (const e of events) {
    const v = e.row[field];
    if (v === null || v === undefined || !e.color) continue;
    const k = keyString(v);
    if (!firstColor.has(k)) firstColor.set(k, e.color);
  }
  const hidden = new Set(groups.hidden);
  const extras: GroupValue[] = extraKeys.map((key) => {
    const row = labels.row(key);
    const raw = row && groups.lookup ? lookupKeyOf(row, groups.lookup) : key;
    const label = (row && groups.lookup ? lookupLabel(row, groups.lookup) : undefined) ?? key;
    return { key, raw, label };
  });
  return [...groups.domain, ...extras].map((v) => ({
    ...v,
    color: byColorMap
      ? (opts.color_map[v.key] ?? null)
      : (firstColor.get(v.key) ?? seen.current.get(v.key) ?? null),
    visible: !hidden.has(v.key),
  }));
}
