// The planner renderer (J8b): a collection drawn as a Week planner in the scroll frame (J8a) —
// a row per value of `row_field` (or the host's rows), in the host's groups that fold, the days
// across under a head of months, ISO weeks and days, and a bar per item over the days it covers,
// packed on as few lines as fit. A drag moves a bar to another row and / or day (or one of its
// ends), asked through the host (`canDrag`, `canDrop`, `beforeChange`) before anything is sent.
//
// The scroll contract is the frame's: the frame stays mounted through a first load, an error and
// its retry, a fold, a refetch and a change from the change feed, so the strip never moves by
// itself. Loading more weeks at the left end keeps what is on screen where it was.
import { isVersionConflict, lookupOf, type PlannerOptions, type Row } from "@jsudc/core";
import { CalendarCheck, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import { tagColumnOptions } from "../kanban/cardTags.js";
import { UdcLookupBatch, useLookupBatch } from "../lookup/batch.js";
import { lookupColor, lookupLabel } from "../lookup/label.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { badgeTone, isTone } from "../table/format.js";
import { EmptyState, ErrorState } from "../table/states.js";
import { useUdcNow } from "../time/clock.js";
import { useTimezone } from "../time/timezone.js";
import { addDays, type CivilDay, dayKey, dayOf, daysBetween, formatDay } from "../time/zoned.js";
import { busyToast } from "../udc/busy.js";
import { useUdcAllRows, useUdcMutate } from "../udc/hooks.js";
import { useUiKit } from "../ui-kit/context.js";
import { usePlannerFolds } from "./fold.js";
import { type PlannerHostOptions, usePlannerHost } from "./host.js";
import {
  columnAt,
  draggedDays,
  isWeekend,
  monthRuns,
  NO_ROW,
  openingColumn,
  type PlannerDragKind,
  type PlannerExtent,
  type PlannerItem,
  type PlannerRow,
  placeItems,
  plannerDayKinds,
  plannerPanels,
  plannerPatch,
  plannerRowFieldType,
  plannerRowsOf,
  plannerWindow,
  plannerWindowFilter,
  toPlannerItems,
  weekRuns,
} from "./model.js";
import {
  type BarLook,
  type DrawnItem,
  PlannerBackdrop,
  type PlannerDayInfo,
  PlannerGroupHead,
  PlannerHead,
  PlannerRowView,
} from "./PlannerParts.js";
import { ScrollFrame, type ScrollFrameHandle, ScrollFramePanel } from "./ScrollFrame.js";

/** The most weeks loading more may grow the strip to. */
const MAX_WEEKS = 156;
/** Within this many columns of an end, the strip loads more. */
const NEAR_END = 3;
const NO_ROWS: readonly Row[] = [];
/** How far (px) the pointer moves before a press on a bar becomes a drag. */
const DRAG_THRESHOLD = 4;

/** The `planner` tab. */
export function PlannerRenderer(props: RendererProps) {
  const opts = props.describe.view.planner_options;
  const { t } = useI18n();
  const def = opts ? props.describe.schema.fields[opts.row_field] : undefined;
  const rowKind = plannerRowFieldType(def);
  if (!opts || !rowKind) {
    return (
      <div
        className="udc:p-8 udc:text-center udc:text-sm udc:text-muted-foreground"
        data-testid="planner-missing"
      >
        {opts
          ? t("APP", "PLANNER_BAD_ROW_FIELD", { field: opts.row_field })
          : t("APP", "PLANNER_NO_OPTIONS")}
      </div>
    );
  }
  return <Planner {...props} opts={opts} rowKind={rowKind} />;
}

/** A drag in progress: what is dragged, from where, and where it would land now. */
interface DragState {
  item: PlannerItem;
  from: PlannerRow;
  kind: PlannerDragKind;
  /** The row and the day shift under the pointer. */
  toKey: string;
  shift: number;
  /** It would change something (another row, other days). */
  moved: boolean;
  /** It moved and `canDrop` does not refuse it. */
  allowed: boolean;
}

function Planner({
  collection,
  describe,
  filter,
  listSearch,
  filtered,
  onClearFilters,
  onCount,
  onRowActivate,
  activeRowId,
  onActiveRowChange,
  planner,
  opts,
  rowKind,
}: RendererProps & {
  opts: PlannerOptions;
  rowKind: NonNullable<ReturnType<typeof plannerRowFieldType>>;
}) {
  const { t, intlLocale } = useI18n();
  const { useToast } = useUiKit();
  const { toast } = useToast();
  const { timeZone } = useTimezone();
  const { schema, capabilities } = describe;
  const host = usePlannerHost(planner);
  const now = useUdcNow();
  const today = dayOf(now, timeZone);
  const todayKey = dayKey(today);

  // --- the window ----------------------------------------------------------------------------
  const [extent, setExtent] = useState<PlannerExtent>({ before: 0, after: 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `today` is read through its key
  const win = useMemo(
    () => plannerWindow(today, opts, extent),
    [todayKey, opts.weeks, opts.weeks_before, opts.week_starts_on, extent],
  );
  const winFirstKey = dayKey(win.first);
  const kinds = useMemo(() => plannerDayKinds(opts, schema), [opts, schema]);
  const listFilter = plannerWindowFilter(filter, opts, kinds, win, timeZone);
  const q = useUdcAllRows({
    collection,
    filter: listFilter,
    sort: [{ field: opts.start_field }],
    capabilities,
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
  });

  // --- writes in flight: the row as it will be, drawn where it was dropped --------------------
  const [pending, setPending] = useState<ReadonlyMap<string, Row>>(new Map());
  // `q.rows` is a new `[]` on every render while nothing is loaded: one empty list instead, so
  // nothing keyed by it (the lookups) starts over each render.
  const listed = q.rows.length > 0 ? q.rows : NO_ROWS;
  const rows = useMemo(
    () => (pending.size === 0 ? listed : listed.map((r) => pending.get(r.__meta.id) ?? r)),
    [listed, pending],
  );
  const items = useMemo(
    () => toPlannerItems(rows, opts, kinds, timeZone),
    [rows, opts, kinds, timeZone],
  );
  const pendingIds = pending;

  useEffect(() => {
    onCount({ shown: items.length, total: q.total ?? items.length });
  }, [onCount, items.length, q.total]);
  useEffect(() => () => onCount(null), [onCount]);

  // --- rows, labels, looks -------------------------------------------------------------------
  const lookupFields = useMemo(
    () => [opts.row_field, opts.color_field].filter((f): f is string => !!f),
    [opts.row_field, opts.color_field],
  );
  const lookups = useLookupBatch(rows, schema, lookupFields);
  const rowEntry = lookups.get(opts.row_field);
  const hostRows = planner?.rows;
  const emptyLabel = opts.empty_label ?? t("APP", "PLANNER_EMPTY_ROW");
  const plannerRows = useMemo(
    () =>
      plannerRowsOf({
        field: opts.row_field,
        kind: rowKind,
        def: schema.fields[opts.row_field],
        rows: items.map((i) => i.row),
        host: hostRows,
        emptyLabel,
        labelOf: rowEntry ? (k) => lookupLabel(rowEntry.row(k), rowEntry.lookup) : undefined,
      }),
    [opts.row_field, rowKind, schema, items, hostRows, emptyLabel, rowEntry],
  );
  const placed = useMemo(
    () => placeItems(items, plannerRows, opts.row_field),
    [items, plannerRows, opts.row_field],
  );
  const panels = useMemo(
    () => plannerPanels(plannerRows, planner?.groups),
    [plannerRows, planner?.groups],
  );
  const folds = usePlannerFolds({
    collection,
    folded: planner?.folded,
    onFoldedChange: planner?.onFoldedChange,
  });
  const groupKeys = useMemo(() => panels.flatMap((p) => (p.group ? [p.group.key] : [])), [panels]);
  const allFolded = groupKeys.length > 0 && groupKeys.every((k) => folds.folded.has(k));

  const titleOf = useCallback(
    (row: Row) => {
      const v = opts.title_field ? row[opts.title_field] : undefined;
      return v === null || v === undefined || v === "" ? row.__meta.id : String(v);
    },
    [opts.title_field],
  );
  const colorEntry = opts.color_field ? lookups.get(opts.color_field) : undefined;
  const colorDef = opts.color_field ? schema.fields[opts.color_field] : undefined;
  const badge = useMemo(
    () => tagColumnOptions(opts.color_field, describe.view.columns),
    [opts.color_field, describe.view.columns],
  );
  const lookOf = useCallback(
    (row: Row): BarLook => {
      const field = opts.color_field;
      if (!field) return { tone: "accent" };
      const value = row[field];
      if (value === null || value === undefined || value === "") return { tone: "accent" };
      if (lookupOf(colorDef) && colorEntry) {
        const target = colorEntry.row(value);
        const color = lookupColor(target, colorEntry.lookup);
        const status = lookupLabel(target, colorEntry.lookup) ?? String(value);
        if (isTone(color)) return { tone: color, status };
        return color ? { tone: null, color, status } : { tone: "accent", status };
      }
      return { tone: badge ? badgeTone(value, badge) : "accent", status: String(value) };
    },
    [opts.color_field, colorDef, colorEntry, badge],
  );
  const dayText = useCallback(
    (d: CivilDay) => formatDay(d, intlLocale, { dateStyle: "medium" }),
    [intlLocale],
  );
  const ariaLabelOf = useCallback(
    (item: PlannerItem, title: string, look: BarLook) => {
      const base =
        daysBetween(item.first, item.last) === 0
          ? t("APP", "PLANNER_BAR_DAY", { title, day: dayText(item.first) })
          : t("APP", "PLANNER_BAR_RANGE", {
              title,
              from: dayText(item.first),
              to: dayText(item.last),
            });
      return look.status ? `${base}, ${look.status}` : base;
    },
    [t, dayText],
  );

  // --- days of the head and the shading ------------------------------------------------------
  const nonWorkingDay = planner?.nonWorkingDay;
  const dayInfos = useMemo<PlannerDayInfo[]>(
    () =>
      Array.from({ length: win.days }, (_, i) => {
        const day = addDays(win.first, i);
        const key = dayKey(day);
        return {
          day,
          key,
          weekend: isWeekend(day),
          off: nonWorkingDay ? nonWorkingDay(key) === true : false,
          today: i === win.todayIndex,
        };
      }),
    [win, nonWorkingDay],
  );
  // The backdrop is the same element for every row; rebuilt only when what it shades changes.
  const shadeKey = dayInfos.map((d) => (d.weekend || d.off ? "1" : "0")).join("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by what it draws
  const backdrop = useMemo(
    () => <PlannerBackdrop days={dayInfos} columns={win.days} />,
    [shadeKey, win.days, win.todayIndex],
  );
  const months = useMemo(() => monthRuns(win.first, win.days), [win]);
  const weeks = useMemo(() => weekRuns(win.first, win.days, opts.week_starts_on), [win, opts]);

  // --- the frame: where it opens, loading more at the ends -----------------------------------
  const frame = useRef<ScrollFrameHandle>(null);
  const initialColumn = openingColumn(win, opts.today_offset_days);
  // Weeks added at the left: the strip moves right by as many columns, so what was on screen
  // stays there (before the paint).
  const lastFirst = useRef(win.first);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the first day changes
  useLayoutEffect(() => {
    const added = daysBetween(win.first, lastFirst.current);
    lastFirst.current = win.first;
    const el = frame.current?.element;
    if (!el || added <= 0) return;
    el.scrollLeft += added * (frame.current?.controller.columnWidthPx() ?? 0);
  }, [winFirstKey]);

  const growing = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the strip has its new days
  useEffect(() => {
    growing.current = false;
  }, [win.days]);
  const loadWeeks = opts.load_weeks;
  const totalWeeks = opts.weeks + extent.before + extent.after;
  const onPositionChange = useCallback(
    (p: { column: number; left: number }) => {
      if (loadWeeks <= 0) return;
      const el = frame.current?.element;
      const colPx = frame.current?.controller.columnWidthPx() ?? 0;
      if (!el || colPx <= 0) return;
      const visible = Math.ceil(el.clientWidth / colPx);
      const grow = Math.min(loadWeeks, MAX_WEEKS - totalWeeks);
      // One growth at a time: the next waits until the strip has its new days.
      if (grow <= 0 || growing.current) return;
      if (p.column <= NEAR_END) {
        growing.current = true;
        setExtent((e) => ({ ...e, before: e.before + grow }));
      } else if (p.column + visible >= win.days - NEAR_END) {
        growing.current = true;
        setExtent((e) => ({ ...e, after: e.after + grow }));
      }
    },
    [loadWeeks, totalWeeks, win.days],
  );

  // --- writes --------------------------------------------------------------------------------
  const mutate = useUdcMutate(collection);
  const readOnly = !capabilities.mutate;
  const fail = useCallback(
    (err: unknown) => {
      const busy = busyToast(err, t);
      if (busy) toast(busy);
      else if (isVersionConflict(err)) {
        toast({
          variant: "warning",
          title: t("APP", "PLANNER_CONFLICT_TITLE"),
          description: t("APP", "PLANNER_CONFLICT_BODY"),
        });
      } else {
        toast({
          variant: "danger",
          title: t("APP", "PLANNER_MOVE_FAILED"),
          description: (err as Error).message,
        });
      }
    },
    [toast, t],
  );

  const write = (drag: DragState, to: PlannerRow) => {
    const { item, from, kind, shift } = drag;
    const patch = plannerPatch({
      item,
      opts,
      kinds,
      rowKind,
      kind,
      from,
      to,
      shift,
      timeZone,
    });
    if (Object.keys(patch).length === 0) return;
    const next = draggedDays(item, kind, shift);
    const id = item.id;
    setPending((m) => new Map(m).set(id, { ...item.row, ...patch } as Row));
    host
      .ask({
        row: item.row,
        kind: kind === "move" ? "move" : "resize",
        patch,
        fromRow: from.value,
        toRow: to.value,
        day: dayKey(next.first),
        lastDay: dayKey(next.last),
      })
      .then(async (out) => {
        if ("skip" in out) {
          // `"handled"`: the host wrote it (a server action): the window is listed again.
          if (out.skip === "handled") await q.refetch();
          return;
        }
        await mutate.mutateAsync({
          op: "update",
          id,
          row: out.send,
          expected_version: item.row.__meta.version,
        });
      })
      .catch(fail)
      .finally(() =>
        setPending((m) => {
          const n = new Map(m);
          n.delete(id);
          return n;
        }),
      );
  };

  // --- the drag ------------------------------------------------------------------------------
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  const suppressClick = useRef(false);
  const rowsByKey = useMemo(() => new Map(plannerRows.map((r) => [r.key, r])), [plannerRows]);
  const rowsRef = useRef(rowsByKey);
  rowsRef.current = rowsByKey;
  const writeRef = useRef(write);
  writeRef.current = write;

  const canDrag = useCallback(
    (row: Row) => {
      if (readOnly) return false;
      const fn = host.get()?.canDrag;
      return fn ? fn(row) !== false : true;
    },
    [readOnly, host],
  );

  const onBarPointerDown = useCallback(
    (
      e: ReactPointerEvent<HTMLElement>,
      item: PlannerItem,
      from: PlannerRow,
      kind: PlannerDragKind,
    ) => {
      if (e.button !== 0 || readOnly) return;
      const el = frame.current?.element;
      if (!el) return;
      const doc = el.ownerDocument;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const colPx = () => frame.current?.controller.columnWidthPx() ?? 0;
      const columns = win.days;
      const stripLeft = () => {
        const body = el.querySelector<HTMLElement>('[data-testid="scroll-frame-row-body"]');
        return body ? body.getBoundingClientRect().left : 0;
      };
      const startColumn = columnAt(startX - stripLeft(), colPx(), columns);
      let started = false;
      let last = { x: startX, y: startY };
      const auto = frame.current?.edgeAutoScroll({ vertical: true }) ?? null;

      const target = (): DragState | null => {
        const hit = doc.elementFromPoint?.(last.x, last.y) as Element | null;
        const rowEl = hit?.closest?.("[data-planner-row]");
        const prev = dragRef.current;
        const toKey = rowEl?.getAttribute("data-planner-row") ?? prev?.toKey ?? from.key;
        const toRow = rowsRef.current.get(toKey);
        // A resize stays in its row.
        const key = kind === "move" && toRow ? toKey : from.key;
        const shift = columnAt(last.x - stripLeft(), colPx(), columns) - startColumn;
        const next = draggedDays(item, kind, shift);
        const moved = key !== from.key || shift !== 0;
        const canDrop = host.get()?.canDrop;
        const allowed =
          moved &&
          canDrop?.(item.row, {
            rowValue: rowsRef.current.get(key)?.value ?? null,
            day: dayKey(next.first),
          }) !== false;
        return { item, from, kind, toKey: key, shift, moved, allowed };
      };
      const update = () => {
        const next = target();
        const prev = dragRef.current;
        if (
          !next ||
          (prev &&
            prev.toKey === next.toKey &&
            prev.shift === next.shift &&
            prev.allowed === next.allowed)
        ) {
          return;
        }
        dragRef.current = next;
        setDrag(next);
      };
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        last = { x: ev.clientX, y: ev.clientY };
        if (!started) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD) return;
          started = true;
          doc.getSelection?.()?.removeAllRanges();
          el.setAttribute("data-dragging", "");
        }
        ev.preventDefault();
        auto?.update(ev.clientX, ev.clientY);
        update();
      };
      const onScroll = () => {
        if (started) update();
      };
      const finish = (commit: boolean) => {
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onCancel);
        doc.removeEventListener("keydown", onKey, true);
        el.removeEventListener("scroll", onScroll);
        auto?.stop();
        el.removeAttribute("data-dragging");
        const d = dragRef.current;
        dragRef.current = null;
        setDrag(null);
        if (!started) return;
        // The click that ends a drag is not a click on the bar.
        suppressClick.current = true;
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
        if (!commit || !d?.allowed) return;
        const to = rowsRef.current.get(d.toKey);
        if (to) writeRef.current(d, to);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        last = { x: ev.clientX, y: ev.clientY };
        if (started) update();
        finish(true);
      };
      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId === pointerId) finish(false);
      };
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape" || !started) return;
        ev.preventDefault();
        ev.stopPropagation();
        finish(false);
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onCancel);
      doc.addEventListener("keydown", onKey, true);
      el.addEventListener("scroll", onScroll, { passive: true });
    },
    [readOnly, win.days, host],
  );

  const onBarClick = useCallback(
    (item: PlannerItem) => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      onActiveRowChange?.(item.row);
      onRowActivate?.(item.row);
    },
    [onActiveRowChange, onRowActivate],
  );

  // --- what each row draws -------------------------------------------------------------------
  const drawnByRow = useMemo(() => {
    const out = new Map<string, DrawnItem[]>();
    for (const [key, list] of placed) {
      out.set(
        key,
        pendingIds.size === 0
          ? list
          : list.map((i) => (pendingIds.has(i.id) ? { ...i, pending: true } : i)),
      );
    }
    return out;
  }, [placed, pendingIds]);
  const previewFor = (key: string): readonly DrawnItem[] | null => {
    if (!drag?.allowed || drag.toKey !== key) return null;
    const days = draggedDays(drag.item, drag.kind, drag.shift);
    return [{ ...drag.item, ...days, preview: true }];
  };
  const EMPTY: readonly DrawnItem[] = [];

  const hostOpts: PlannerHostOptions | undefined = planner;
  const counts = new Map(plannerRows.map((r) => [r.key, drawnByRow.get(r.key)?.length ?? 0]));

  const frameStyle = {
    "--udc-frame-row-height": "var(--udc-planner-line-height, 2.25rem)",
  } as CSSProperties;

  const corner = (
    <div className="udc-planner-corner">
      {groupKeys.length > 0 ? (
        <button
          type="button"
          data-testid="planner-fold-all"
          className="udc-planner-corner-button"
          aria-label={t("APP", allFolded ? "PLANNER_UNFOLD_ALL" : "PLANNER_FOLD_ALL")}
          title={t("APP", allFolded ? "PLANNER_UNFOLD_ALL" : "PLANNER_FOLD_ALL")}
          onClick={() => folds.setAll(groupKeys, !allFolded)}
        >
          {allFolded ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
        </button>
      ) : null}
      <button
        type="button"
        data-testid="planner-today"
        className="udc-planner-corner-button udc-planner-today-button"
        title={t("APP", "PLANNER_GO_TODAY")}
        onClick={() =>
          frame.current?.scrollToColumn(openingColumn(win, opts.today_offset_days), {
            behavior: "smooth",
          })
        }
      >
        <CalendarCheck aria-hidden />
        {t("APP", "PLANNER_TODAY")}
      </button>
    </div>
  );

  return (
    <UdcLookupBatch value={lookups}>
      <div
        className="udc-planner udc:flex udc:min-h-0 udc:flex-1 udc:flex-col"
        data-testid="planner"
        data-from={dayKey(win.first)}
        data-days={win.days}
        data-today={todayKey}
        data-dragging={drag ? "" : undefined}
      >
        <AllRowsStatus result={q} />
        {q.error ? (
          <div className="udc:border-b udc:border-border" data-testid="planner-error">
            <ErrorState error={q.error} onRetry={() => void q.refetch()} />
          </div>
        ) : null}
        {filtered && !q.isFetching && items.length === 0 && !q.error ? (
          <div className="udc:border-b udc:border-border">
            <EmptyState collection={collection} filtered onClear={onClearFilters} />
          </div>
        ) : null}
        <div className="udc:relative udc:min-h-0 udc:flex-1 udc:p-2">
          <ScrollFrame
            ref={frame}
            columns={win.days}
            columnWidth={opts.day_width}
            initialColumn={initialColumn}
            resetKey={collection}
            aria-label={t("APP", "TAB_PLANNER")}
            aria-rowcount={plannerRows.length + 3}
            data-testid="planner-frame"
            className="udc-planner-frame"
            style={frameStyle}
            onPositionChange={onPositionChange}
            corner={corner}
            head={
              <PlannerHead
                months={months}
                weeks={weeks}
                days={dayInfos}
                onDayOpen={hostOpts?.onDayOpen ? (day) => host.get()?.onDayOpen?.(day) : undefined}
              />
            }
          >
            {panels.map((panel) => {
              const key = panel.group?.key ?? "\u0000rest";
              const folded = panel.group ? folds.folded.has(panel.group.key) : false;
              return (
                <ScrollFramePanel
                  key={key}
                  data-group={panel.group?.key}
                  data-testid="planner-panel"
                  folded={folded}
                  head={
                    panel.group ? (
                      <PlannerGroupHead
                        groupKey={panel.group.key}
                        label={panel.group.label}
                        rows={panel.rows.length}
                        folded={folded}
                        onToggle={() => folds.set(panel.group?.key ?? "", !folded)}
                      />
                    ) : undefined
                  }
                >
                  {panel.rows.map((r) => {
                    const own = drawnByRow.get(r.key) ?? EMPTY;
                    const preview = previewFor(r.key);
                    return (
                      <PlannerRowView
                        key={r.key === NO_ROW ? "\u0000none" : r.key}
                        row={r}
                        items={preview ? [...own, ...preview] : own}
                        window={win}
                        labelDays={opts.label_days}
                        backdrop={backdrop}
                        dragId={drag?.item.id ?? null}
                        activeRowId={activeRowId}
                        titleOf={titleOf}
                        lookOf={lookOf}
                        ariaLabelOf={ariaLabelOf}
                        canDrag={canDrag}
                        onBarPointerDown={onBarPointerDown}
                        onBarClick={onBarClick}
                        renderBar={hostOpts?.renderBar}
                        renderRowHead={
                          hostOpts?.renderRowHead
                            ? (row, ctx) =>
                                hostOpts.renderRowHead?.(row, {
                                  ...ctx,
                                  count: counts.get(row.key) ?? 0,
                                })
                            : undefined
                        }
                        refused={drag?.moved && !drag.allowed && drag.toKey === r.key}
                      />
                    );
                  })}
                </ScrollFramePanel>
              );
            })}
          </ScrollFrame>
        </div>
      </div>
    </UdcLookupBatch>
  );
}
