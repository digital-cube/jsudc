import {
  type CalendarOptions,
  type CalendarPreset,
  type FilterNode,
  isVersionConflict,
} from "@jsudc/core";
import { ChevronLeft, ChevronRight, Globe } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { useKanbanBoard } from "../kanban/useKanbanBoard.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { EmptyState, ErrorState } from "../table/states.js";
import { useUdcNow } from "../time/clock.js";
import { useTimezone } from "../time/timezone.js";
import {
  type CivilDay,
  dayKey,
  dayOf,
  daysBetween,
  offsetLabel,
  offsetMinutes,
  zoneCity,
} from "../time/zoned.js";
import { busyToast } from "../udc/busy.js";
import { useUdcAllRows, useUdcMutate } from "../udc/hooks.js";
import { useUiKit } from "../ui-kit/context.js";
import { AgendaList } from "./AgendaList.js";
import { CalendarLegend } from "./CalendarLegend.js";
import { EventDetail } from "./EventDetail.js";
import { moveDaysKind, moveKind, useCalendarHost } from "./host.js";
import { useCalendarGroups, useLegendEntries, withGroupCondition } from "./legend.js";
import { MonthGrid } from "./MonthGrid.js";
import {
  allDayPatch,
  type CalendarEvent,
  canCreate,
  canCreateAllDay,
  computeWindow,
  dragDays,
  type EventDays,
  movePatch,
  moveToDay,
  newEventRow,
  toEvents,
  windowBetween,
  windowFilter,
  windowLabel,
  withDays,
} from "./model.js";
import { prefillFromFilter } from "./prefill.js";
import { TimeGrid } from "./TimeGrid.js";
import { useCalendarUrl } from "./useCalendarUrl.js";

export { prefillFromFilter };

/** The `calendar` tab: the window of a preset, asked from the server, drawn in the header's zone. */
export function CalendarRenderer(props: RendererProps) {
  const opts = props.describe.view.calendar_options;
  const { t } = useI18n();
  if (!opts) {
    return (
      <div
        className="udc:p-8 udc:text-center udc:text-sm udc:text-muted-foreground"
        data-testid="calendar-missing"
      >
        {t("APP", "CAL_NO_OPTIONS")}
      </div>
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
  const { Button, Segmented, useToast } = useUiKit();
  const { t, intlLocale } = useI18n();
  const { toast } = useToast();
  const { timeZone, controlled, onPick, setPickerOpen } = useTimezone();
  // The host's picker, jsudc's (the header's), or none: the host owns the zone and has no picker.
  const pick = onPick ?? (controlled ? null : () => setPickerOpen(true));
  const { schema, capabilities } = describe;
  // The host's clock, a tick a minute: the now line and "today".
  const now = useUdcNow();
  const today = dayOf(now, timeZone);
  const url = useCalendarUrl(opts, today);
  const { preset, anchor } = url;
  // Cheap, and a new object each render: the list key is hashed by value, so nothing refetches.
  const win = computeWindow(preset, anchor, opts, timeZone);

  // On a kanban collection the calendar shows the board the board tab shows (`?board=`).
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
  const listFilter = windowFilter(
    withGroupCondition(base, groups?.condition ?? undefined),
    opts,
    win,
    timeZone,
  );
  const q = useUdcAllRows({
    collection,
    filter: listFilter,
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
  // An all-day bar's are its new dates.
  const [pending, setPending] = useState<
    ReadonlyMap<string, { start: number; end: number } | { days: EventDays }>
  >(new Map());
  const events = useMemo(
    () =>
      toEvents(noneShown ? [] : q.rows, opts, { busy: t("APP", "CAL_BUSY") }, timeZone).map((e) => {
        const p = pending.get(e.id);
        if (!p) return e;
        return "days" in p ? withDays(e, p.days, timeZone) : { ...e, ...p };
      }),
    [q.rows, noneShown, opts, pending, t, timeZone],
  );
  const legend = useLegendEntries(groups, events, opts);

  useEffect(() => {
    onCount({ shown: events.length, total: q.total ?? events.length });
  }, [onCount, events.length, q.total]);
  useEffect(() => () => onCount(null), [onCount]);

  const readOnly = !capabilities.mutate;
  const creatable = !readOnly && canCreate(opts, schema);
  const allDayCreatable = !readOnly && canCreateAllDay(opts, schema);
  const mutate = useUdcMutate(collection);
  const [detail, setDetail] = useState<{ id: string; el: HTMLElement } | null>(null);
  const detailEvent = detail
    ? events.find((e) => e.id === detail.id && e.look !== "busy")
    : undefined;

  const fail = useCallback(
    (err: unknown, title: string) => {
      const busy = busyToast(err, t);
      if (busy) {
        toast(busy);
      } else if (isVersionConflict(err)) {
        toast({
          variant: "warning",
          title: t("APP", "CAL_CONFLICT_TITLE"),
          description: t("APP", "CAL_CONFLICT_BODY"),
        });
      } else {
        toast({ variant: "danger", title, description: (err as Error).message });
      }
    },
    [toast, t],
  );

  // The host's `beforeChange`, asked before every move, resize, edit and Delete writes.
  const ask = useCalendarHost(calendar);
  /** The host wrote the change itself: the window is listed again. */
  const relist = () => q.refetch();

  const move = (
    ev: CalendarEvent,
    start: number,
    end: number,
    kind: "move" | "resize" = moveKind(ev, start, end),
  ) => write(ev, kind, { start, end }, movePatch(opts, start, end, timeZone));
  /** An all-day bar: its two dates, never a timestamp. */
  const moveDays = (ev: CalendarEvent, days: EventDays, kind?: "move" | "resize") =>
    write(
      ev,
      kind ?? (ev.days ? moveDaysKind(ev.days, days) : "move"),
      { days },
      allDayPatch(opts, days),
    );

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

  const save = async (ev: CalendarEvent, field: string, value: unknown) => {
    try {
      const out = await ask({ row: ev.row, kind: "edit", patch: { [field]: value } });
      if ("skip" in out) {
        // `false`: the field shows the row's value again; `handled`: the row as the host left it.
        if (out.skip === "handled") void relist();
        return;
      }
      await mutate.mutateAsync({
        op: "update",
        id: ev.id,
        row: out.send,
        expected_version: ev.row.__meta.version,
      });
    } catch (err) {
      fail(err, t("APP", "CAL_MOVE_FAILED"));
      throw err;
    }
  };

  const remove = async (ev: CalendarEvent) => {
    try {
      const out = await ask({ row: ev.row, kind: "delete", patch: null });
      if ("skip" in out) {
        if (out.skip === "handled") {
          setDetail(null);
          void relist();
        }
        return;
      }
      await mutate.mutateAsync({
        op: "delete",
        id: ev.id,
        expected_version: ev.row.__meta.version,
      });
      setDetail(null);
    } catch (err) {
      fail(err, t("APP", "CAL_DELETE_FAILED"));
    }
  };

  const create = (title: string, start: number) => {
    const row = newEventRow({
      opts,
      schema,
      title,
      start,
      timeZone,
      prefill: prefillFromFilter(filter, schema),
    });
    if (!row) return;
    mutate
      .mutateAsync({ op: "insert", row })
      .catch((err: unknown) => fail(err, t("APP", "CAL_ADD_FAILED")));
  };

  const createAllDay = (title: string, day: CivilDay) => {
    const row = newEventRow({
      opts,
      schema,
      title,
      start: 0,
      timeZone,
      prefill: prefillFromFilter(filter, schema),
      allDay: day,
    });
    if (!row) return;
    mutate
      .mutateAsync({ op: "insert", row })
      .catch((err: unknown) => fail(err, t("APP", "CAL_ADD_FAILED")));
  };

  if (q.error && q.rows.length === 0) {
    return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  }

  const [from, to] = windowBetween(win, timeZone);
  const zoneOffset = offsetLabel(offsetMinutes(win.from, timeZone));
  const zoneText =
    zoneCity(timeZone) === zoneOffset ? zoneOffset : `${zoneCity(timeZone)} · ${zoneOffset}`;
  const grid = {
    win,
    events,
    opts,
    timeZone,
    today,
    readOnly,
    // A busy block has no detail: there is nothing of it to show.
    onOpen: (ev: CalendarEvent, el: HTMLElement) =>
      ev.look === "busy" ? undefined : setDetail({ id: ev.id, el }),
    onDay: url.openDay,
  };

  return (
    <div
      className="udc-calendar udc:flex udc:min-h-0 udc:flex-1 udc:flex-col"
      data-testid="calendar"
      data-preset={preset}
      data-date={dayKey(anchor)}
      data-from={from}
      data-to={to}
      data-tz={timeZone}
    >
      <div
        data-testid="cal-toolbar"
        className="udc:flex udc:flex-wrap udc:items-center udc:gap-2 udc:border-b udc:border-border udc:px-3 udc:py-2"
      >
        <Button size="sm" data-testid="cal-today" onClick={() => url.setAnchor(today)}>
          {t("APP", "CAL_TODAY")}
        </Button>
        <div className="udc:flex udc:items-center">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("APP", "CAL_PREV")}
            data-testid="cal-prev"
            onClick={() => url.step(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("APP", "CAL_NEXT")}
            data-testid="cal-next"
            onClick={() => url.step(1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <h2
          className="udc:text-sm udc:font-semibold udc:tracking-tight udc:tabular-nums"
          data-testid="cal-label"
        >
          {windowLabel(win, intlLocale)}
        </h2>
        {pick ? (
          <button
            type="button"
            data-testid="cal-zone"
            title={t("APP", "CAL_ZONE_HINT", { zone: timeZone })}
            onClick={pick}
            className="udc:inline-flex udc:h-6 udc:items-center udc:gap-1 udc:rounded-full udc:bg-muted udc:px-2 udc:text-[11px] udc:font-medium udc:text-muted-foreground udc:hover:bg-selected udc:hover:text-foreground"
          >
            <Globe className="udc:size-3" />
            {zoneText}
          </button>
        ) : (
          // The host owns the zone and has no picker to offer: the zone, as text.
          <span
            data-testid="cal-zone"
            title={t("APP", "CAL_ZONE_HINT", { zone: timeZone })}
            className="udc:inline-flex udc:h-6 udc:items-center udc:gap-1 udc:rounded-full udc:bg-muted udc:px-2 udc:text-[11px] udc:font-medium udc:text-muted-foreground"
          >
            <Globe className="udc:size-3" />
            {zoneText}
          </span>
        )}
        <Segmented<CalendarPreset>
          className="udc:ml-auto"
          aria-label={t("APP", "CAL_PRESETS")}
          data-testid="cal-presets"
          value={preset}
          onChange={url.setPreset}
          options={opts.available_presets.map((p) => ({
            value: p,
            testId: `cal-preset-${p}`,
            label: t("APP", `CAL_PRESET_${p.toUpperCase()}`),
          }))}
        />
      </div>
      {groups && legend.length > 0 ? (
        <CalendarLegend entries={legend} onToggle={groups.toggle} onShowAll={groups.showAll} />
      ) : null}
      <AllRowsStatus result={q} />
      {filtered && !q.isFetching && events.length === 0 ? (
        <div className="udc:border-b udc:border-border">
          <EmptyState collection={collection} filtered onClear={onClearFilters} />
        </div>
      ) : null}
      {preset === "agenda" ? (
        <AgendaList
          win={win}
          events={events}
          timeZone={timeZone}
          today={today}
          // Fetching, or the filter's own empty state is up: no second "nothing".
          hideEmpty={q.isFetching || filtered}
          onOpen={grid.onOpen}
        />
      ) : preset === "month" ? (
        <MonthGrid
          {...grid}
          onMoveToDay={(ev, day, from) => {
            if (ev.days) {
              const shift = daysBetween(from, day);
              if (shift !== 0) moveDays(ev, dragDays(ev.days, "move", shift), "move");
              return;
            }
            const next = moveToDay(ev, day, timeZone);
            if (next.start !== ev.start) move(ev, next.start, next.end, "move");
          }}
        />
      ) : (
        <TimeGrid
          {...grid}
          now={now}
          creatable={creatable}
          onMove={move}
          onCreate={create}
          allDayCreatable={allDayCreatable}
          onMoveDays={moveDays}
          onCreateAllDay={createAllDay}
          host={calendar}
        />
      )}
      {detail && detailEvent ? (
        <EventDetail
          key={detail.id}
          ev={detailEvent}
          anchor={detail.el}
          collection={collection}
          describe={describe}
          opts={opts}
          timeZone={timeZone}
          readOnly={readOnly || !detailEvent.editable}
          onClose={() => setDetail(null)}
          onSave={(field, value) => save(detailEvent, field, value)}
          onDelete={() => remove(detailEvent)}
        />
      ) : null}
    </div>
  );
}
