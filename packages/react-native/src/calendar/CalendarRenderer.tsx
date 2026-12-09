// The calendar renderer on React Native (spec 2026-11-30 §5.4, §8.4): the window of a preset,
// asked from the server in the display zone, drawn as a time grid (day, work week, week, two
// weeks), a month with the selected day's agenda, or an agenda of the window (`agenda`). The model is headless' and the web's:
// `useCalendarUrl` (`preset` and `date` in the view's URL state), `computeWindow`, `windowFilter`,
// `windowLabel`, `toEvents`, `movePatch`, `newEventRow`, `canCreate`, `prefillFromFilter`.
//
// Writes are the web's: a move or a resize is drawn where it was dropped until the server answers
// (`pending`); a conflict is a toast, and `useUdcMutate` puts the server's row in the cache, so the
// event snaps back to it. A tap on an event opens the detail sheet (`detail.fields`, the editable
// ones editable, "Move…" with pickers, Delete); a tap on empty time opens the new-event sheet.
// With `all_day_field`, an all-day event is a date: "Move…" changes its first and last day and
// writes `allDayPatch`'s two dates, and a tap on an empty day of the all-day row opens the
// new-event sheet for an all-day event of that day.
// On a kanban collection the calendar shows the board the board tab shows (`board`), and its
// toolbar is the board switcher (index.ts).
import {
  type CalendarOptions,
  type CalendarPreset,
  type FilterNode,
  isVersionConflict,
} from "@jsudc/core";
import {
  allDayPatch,
  busyMessage,
  type CalendarEvent,
  type CivilDay,
  canCreate,
  canCreateAllDay,
  computeWindow,
  dayKey,
  dayOf,
  type EventDays,
  isoInZone,
  moveDaysKind,
  moveKind,
  movePatch,
  newEventRow,
  offsetLabel,
  offsetMinutes,
  prefillFromFilter,
  toEvents,
  useCalendarGroups,
  useCalendarHost,
  useCalendarUrl,
  useKanbanBoard,
  useLegendEntries,
  useTimezone,
  useUdcAllRows,
  useUdcMutate,
  useUdcNow,
  windowFilter,
  windowLabel,
  withDays,
  withGroupCondition,
  zoneCity,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { ChevronLeftIcon, ChevronRightIcon, GlobeIcon, LayersIcon } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import { MIN_TOUCH } from "../kit/types.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { fontFamilyOf, useResolveToken, useUdcTheme } from "../theme/theme.js";
import { AgendaList } from "./AgendaList.js";
import { LegendSheet } from "./legend.js";
import { MonthView } from "./MonthView.js";
import { EventDetailSheet, MoveDaysSheet, MoveSheet, NewEventSheet, ZonePicker } from "./sheets.js";
import { useSwipe } from "./swipe.js";
import { TimeGrid } from "./TimeGrid.js";

type Sheet =
  | { kind: "detail"; id: string }
  | { kind: "move"; id: string }
  | { kind: "new"; day: CivilDay; minutes: number; allDay?: boolean };

/**
 * The `calendar` tab.
 */
export function CalendarRenderer(props: RendererProps) {
  const opts = props.describe.view.calendar_options;
  const theme = useUdcTheme();
  const { t } = useI18n();
  if (!opts) {
    return (
      <View testID="calendar-missing" style={styles.message}>
        <Text style={{ color: theme.colors.mutedForeground }}>{t("APP", "CAL_NO_OPTIONS")}</Text>
      </View>
    );
  }
  return <Calendar {...props} opts={opts} />;
}

function Calendar({
  collection,
  describe,
  filter,
  listSearch,
  filtered,
  onClearFilters,
  onCount,
  calendar,
  opts,
}: RendererProps & { opts: CalendarOptions }) {
  const { Button, IconButton, Segmented } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const resolve = useResolveToken();
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  const { timeZone, controlled, onPick } = useTimezone();
  const { schema, capabilities } = describe;
  // The host's clock (`UdcProvider now`), a tick a minute: the now line and "today".
  const now = useUdcNow();
  const today = dayOf(now, timeZone);
  const url = useCalendarUrl(opts, today);
  const { preset, anchor } = url;
  const win = computeWindow(preset, anchor, opts, timeZone);

  // On a kanban collection the calendar shows the board the board tab shows (`board`).
  const kanban = describe.view.kanban_options;
  const board = useKanbanBoard(describe);
  const boardId = kanban ? board.boardId : null;
  const base = useMemo<FilterNode | undefined>(() => {
    if (!kanban || !boardId) return filter;
    const onBoard: FilterNode = { field: kanban.ticket_board_field, op: "eq", value: boardId };
    return filter ? { and: [filter, onBoard] } : onBoard;
  }, [filter, kanban, boardId]);

  // The legend (`group_field`): a hidden value is not asked for. Every one hidden: nothing is.
  const groups = useCalendarGroups(opts, schema);
  const noneShown = groups?.condition === null;
  const q = useUdcAllRows({
    collection,
    filter: windowFilter(
      withGroupCondition(base, groups?.condition ?? undefined),
      opts,
      win,
      timeZone,
    ),
    sort: [{ field: opts.start_field }],
    capabilities,
    // With a value hidden, the lookup's targets decide the condition: wait for them, ask once.
    enabled:
      (!kanban || boardId !== null) &&
      !noneShown &&
      (!groups || groups.hidden.length === 0 || groups.ready),
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
  });

  // Moves in flight: drawn where they were dropped until the server answers.
  // An all-day event's are its new dates.
  const [pending, setPending] = useState<
    ReadonlyMap<string, { start: number; end: number } | { days: EventDays }>
  >(new Map());
  const events = useMemo(
    () =>
      toEvents(noneShown ? [] : q.rows, opts, { busy: t("APP", "CAL_BUSY") }, timeZone).map((e) => {
        const p = pending.get(e.id);
        // The colour as the theme draws it: a token (`var(--chart-3)`) or a plain colour.
        const color = e.color ? resolve(e.color) : null;
        if (!p) return { ...e, color };
        return "days" in p ? { ...withDays(e, p.days, timeZone), color } : { ...e, ...p, color };
      }),
    [q.rows, noneShown, opts, pending, resolve, t, timeZone],
  );
  const legend = useLegendEntries(groups, events, opts);
  const [legendOpen, setLegendOpen] = useState(false);
  const hiddenCount = legend.filter((e) => !e.visible).length;

  useEffect(() => {
    onCount({ shown: events.length, total: q.total ?? events.length });
  }, [onCount, events.length, q.total]);
  useEffect(() => () => onCount(null), [onCount]);

  const readOnly = !capabilities.mutate;
  const creatable = !readOnly && canCreate(opts, schema);
  const allDayCreatable = !readOnly && canCreateAllDay(opts, schema);
  const mutate = useUdcMutate(collection);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [zoneOpen, setZoneOpen] = useState(false);
  // The host's picker, the package's sheet, or none: the host owns the zone and has no picker.
  const pickZone = onPick ?? (controlled ? null : () => setZoneOpen(true));
  // A busy block has no detail and is never moved.
  const sheetEvent =
    sheet && sheet.kind !== "new"
      ? events.find((e) => e.id === sheet.id && e.look !== "busy")
      : undefined;

  const fail = useCallback(
    (err: unknown, title: string) => {
      const busy = busyMessage(err, t);
      if (busy) {
        toast.show({ message: `${busy.title}: ${busy.description}`, tone: "warning" });
      } else if (isVersionConflict(err)) {
        toast.show({
          message: `${t("APP", "CAL_CONFLICT_TITLE")}. ${t("APP", "CAL_CONFLICT_BODY")}`,
          tone: "warning",
        });
      } else {
        toast.show({ message: `${title}: ${(err as Error).message}`, tone: "danger" });
      }
    },
    [toast, t],
  );

  // The host's `beforeChange` (`calendar` prop), asked before every move, resize, edit and Delete.
  const ask = useCalendarHost(calendar);
  /** The host wrote the change itself: the window is listed again. */
  const relist = () => q.refetch();

  const move = (
    ev: CalendarEvent,
    start: number,
    end: number,
    kind: "move" | "resize" = moveKind(ev, start, end),
  ) => {
    if (start === ev.start && end === ev.end) return;
    write(ev, kind, { start, end }, movePatch(opts, start, end, timeZone));
  };
  /** An all-day event: its two dates, never a timestamp. */
  const moveDays = (ev: CalendarEvent, days: EventDays) =>
    write(ev, ev.days ? moveDaysKind(ev.days, days) : "move", { days }, allDayPatch(opts, days));

  // Drawn where it was dropped while the host is asked and the server answers; `false` from the
  // host (or a failure) lets it snap back.
  const write = (
    ev: CalendarEvent,
    kind: "move" | "resize",
    shown: { start: number; end: number } | { days: EventDays },
    patch: Record<string, string>,
  ) => {
    setPending((m) => new Map(m).set(ev.id, shown));
    ask({ row: ev.row, kind, patch })
      .then(async (out) => {
        if ("skip" in out) {
          if (out.skip === "handled") await relist();
          return;
        }
        await mutate.mutateAsync({
          op: "update",
          id: ev.id,
          row: out.send,
          expected_version: ev.row.__meta.version,
        });
      })
      .catch((err: unknown) => fail(err, t("APP", "CAL_MOVE_FAILED")))
      .finally(() =>
        setPending((m) => {
          const next = new Map(m);
          next.delete(ev.id);
          return next;
        }),
      );
  };

  /**
   * The detail sheet's Save asks first: `false` keeps the sheet with the row's values,
   * `handled` closes it (its copy of the row is the old one) and lists the window again.
   */
  const beforeSave = async (ev: CalendarEvent, patch: Record<string, unknown>) => {
    const out = await ask({ row: ev.row, kind: "edit", patch });
    if ("skip" in out) {
      if (out.skip === "handled") {
        setSheet(null);
        void relist();
      }
      return out.skip === "handled" ? ("handled" as const) : false;
    }
    return out.send;
  };

  const remove = async (ev: CalendarEvent) => {
    try {
      const out = await ask({ row: ev.row, kind: "delete", patch: null });
      if ("skip" in out) {
        if (out.skip === "handled") {
          setSheet(null);
          void relist();
        }
        return;
      }
      await mutate.mutateAsync({
        op: "delete",
        id: ev.id,
        expected_version: ev.row.__meta.version,
      });
      setSheet(null);
    } catch (err) {
      fail(err, t("APP", "CAL_DELETE_FAILED"));
    }
  };

  const prefill = useMemo(() => prefillFromFilter(filter, schema), [filter, schema]);
  const create = (title: string, start: number, allDay?: CivilDay) => {
    const row = newEventRow({ opts, schema, title, start, timeZone, prefill, allDay });
    if (!row) return;
    mutate
      .mutateAsync({ op: "insert", row })
      .catch((err: unknown) => fail(err, t("APP", "CAL_ADD_FAILED")));
  };

  const swipe = useSwipe(url.step);

  if (q.error && q.rows.length === 0) {
    return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  }

  const zoneOffset = offsetLabel(offsetMinutes(win.from, timeZone));
  const zoneText =
    zoneCity(timeZone) === zoneOffset ? zoneOffset : `${zoneCity(timeZone)} · ${zoneOffset}`;
  const colours = new Set(events.map((e) => e.color ?? "")).size;
  const label = windowLabel(win, intlLocale);
  const sans = fontFamilyOf(theme, "sans");
  const grid = {
    win,
    events,
    opts,
    timeZone,
    today,
    readOnly,
    onOpen: (ev: CalendarEvent) =>
      ev.look === "busy" ? undefined : setSheet({ kind: "detail", id: ev.id }),
    onDay: url.openDay,
    onStep: url.step,
  };

  const zoneLabel = (
    <>
      <GlobeIcon size={12} color={c.mutedForeground} />
      <Text
        testID="cal-zone-label"
        numberOfLines={1}
        style={[styles.zoneText, { color: c.mutedForeground, fontFamily: sans }]}
      >
        {zoneText}
      </Text>
    </>
  );
  return (
    <View
      testID="calendar"
      style={styles.root}
      // What a test reads off the root, as the web's data attributes.
      {...{
        dataSet: {
          preset,
          date: dayKey(anchor),
          from: isoInZone(win.from, timeZone, true),
          to: isoInZone(win.to, timeZone, true),
          tz: timeZone,
        },
      }}
    >
      <View testID="cal-toolbar" style={[styles.toolbar, { borderBottomColor: c.border }]}>
        {opts.available_presets.length > 1 ? (
          <Segmented
            testID="cal-preset"
            label={t("APP", "CAL_PRESETS")}
            value={preset}
            onChange={(p) => url.setPreset(p as CalendarPreset)}
            options={opts.available_presets.map((p) => ({
              value: p,
              label: t("APP", `CAL_PRESET_${p.toUpperCase()}`),
            }))}
            scrollable={opts.available_presets.length > 4}
          />
        ) : null}
        <View style={styles.nav} {...swipe.panHandlers}>
          <Button
            testID="cal-today"
            size="sm"
            label={t("APP", "CAL_TODAY")}
            onPress={() => url.setAnchor(today)}
          />
          <IconButton
            testID="cal-prev"
            icon={ChevronLeftIcon}
            label={t("APP", "CAL_PREV")}
            variant="ghost"
            onPress={() => url.step(-1)}
          />
          <IconButton
            testID="cal-next"
            icon={ChevronRightIcon}
            label={t("APP", "CAL_NEXT")}
            variant="ghost"
            onPress={() => url.step(1)}
          />
          <Text
            testID="cal-label"
            accessibilityRole="header"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[styles.label, { color: c.foreground, fontFamily: sans }]}
          >
            {label}
          </Text>
          {groups && legend.length > 0 ? (
            <IconButton
              testID="cal-legend-open"
              icon={LayersIcon}
              label={
                hiddenCount > 0
                  ? `${t("APP", "CAL_LEGEND")} (${hiddenCount}/${legend.length})`
                  : t("APP", "CAL_LEGEND")
              }
              variant={hiddenCount > 0 ? "outline" : "ghost"}
              onPress={() => setLegendOpen(true)}
            />
          ) : null}
          {pickZone ? (
            <Pressable
              testID="cal-zone"
              accessibilityRole="button"
              accessibilityLabel={`${kt("CAL_ZONE")}: ${zoneText}`}
              accessibilityHint={t("APP", "CAL_ZONE_HINT", { zone: timeZone })}
              onPress={pickZone}
              hitSlop={8}
              style={({ pressed }) => [
                styles.zone,
                { backgroundColor: pressed ? c.selected : c.muted, borderRadius: 999 },
              ]}
            >
              {zoneLabel}
            </Pressable>
          ) : (
            // The host owns the zone and has no picker to offer: the zone, as text.
            <View
              testID="cal-zone"
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${kt("CAL_ZONE")}: ${zoneText}`}
              style={[styles.zone, { backgroundColor: c.muted, borderRadius: 999 }]}
            >
              {zoneLabel}
            </View>
          )}
        </View>
        {/* What a flow cannot see: the colours. Read by a screen reader and asserted by a flow. */}
        <View
          testID="cal-summary"
          accessible
          accessibilityLabel={kt("CAL_SUMMARY", { count: events.length, colours })}
          style={styles.summary}
        />
      </View>
      <AllRowsStatus result={q} />
      {filtered && !q.isFetching && events.length === 0 ? (
        <View style={[styles.noMatches, { borderBottomColor: c.border }]}>
          <EmptyState collection={collection} filtered onClear={onClearFilters} />
        </View>
      ) : null}
      {preset === "agenda" ? (
        <AgendaList
          {...grid}
          describe={describe}
          // Fetching, or the filter's own empty state is up: no second "nothing".
          hideEmpty={q.isFetching || filtered}
        />
      ) : preset === "month" ? (
        <MonthView {...grid} describe={describe} />
      ) : (
        <TimeGrid
          {...grid}
          now={now}
          creatable={creatable}
          onMove={move}
          onCreate={(day, minutes) => setSheet({ kind: "new", day, minutes })}
          allDayCreatable={allDayCreatable}
          onCreateAllDay={(day) => setSheet({ kind: "new", day, minutes: 0, allDay: true })}
          host={calendar}
        />
      )}
      {sheet?.kind === "detail" && sheetEvent ? (
        <EventDetailSheet
          ev={sheetEvent}
          collection={collection}
          describe={describe}
          opts={opts}
          timeZone={timeZone}
          readOnly={readOnly || !sheetEvent.editable}
          onClose={() => setSheet(null)}
          onMove={() => setSheet({ kind: "move", id: sheetEvent.id })}
          onDelete={() => remove(sheetEvent)}
          beforeSave={(patch) => beforeSave(sheetEvent, patch)}
        />
      ) : null}
      {sheet?.kind === "move" && sheetEvent?.days && !readOnly && sheetEvent.editable ? (
        <MoveDaysSheet
          ev={sheetEvent}
          onClose={() => setSheet({ kind: "detail", id: sheetEvent.id })}
          onMove={(days, base) => {
            moveDays(base, days);
            setSheet(null);
          }}
        />
      ) : sheet?.kind === "move" && sheetEvent && !readOnly && sheetEvent.editable ? (
        <MoveSheet
          ev={sheetEvent}
          opts={opts}
          timeZone={timeZone}
          onClose={() => setSheet({ kind: "detail", id: sheetEvent.id })}
          onMove={(start, end, base) => {
            move(base, start, end);
            setSheet(null);
          }}
        />
      ) : null}
      {sheet?.kind === "new" ? (
        <NewEventSheet
          day={sheet.day}
          minutes={sheet.minutes}
          allDay={sheet.allDay}
          collection={collection}
          schema={schema}
          prefill={prefill}
          timeZone={timeZone}
          onClose={() => setSheet(null)}
          onCreate={(title, start) => {
            setSheet(null);
            create(title, start, sheet.allDay ? sheet.day : undefined);
          }}
        />
      ) : null}
      <ZonePicker open={zoneOpen} onClose={() => setZoneOpen(false)} />
      {groups ? (
        <LegendSheet
          open={legendOpen}
          entries={legend}
          onClose={() => setLegendOpen(false)}
          onToggle={groups.toggle}
          onShowAll={groups.showAll}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32 },
  toolbar: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  nav: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: MIN_TOUCH },
  label: { flex: 1, fontSize: 15, fontWeight: "600", marginLeft: 4 },
  zone: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 26,
    maxWidth: 150,
  },
  zoneText: { fontSize: 11, fontWeight: "500", flexShrink: 1 },
  summary: { position: "absolute", right: 0, bottom: 0, width: 1, height: 1 },
  noMatches: { maxHeight: 260, borderBottomWidth: StyleSheet.hairlineWidth },
});
