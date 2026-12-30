// The planner renderer: a collection drawn in the scroll frame (J8a) — a row per value of
// `row_field` (or the host's rows), in the host's groups that fold, and the items placed by
// their days. Two presets (J8c): `weeks` (J8b), the days across under a head of months, ISO
// weeks and days, a bar per item packed on as few lines as fit; `day`, one day, each row's
// items as cards side by side. Beside the grid, optionally, the column of unplaced items (no
// row value; no day at all). A drag moves an item between rows, days and the column (or one of
// a bar's ends); "Move to…" does the same without a pointer. Both are asked through the host
// (`canDrag`, `canDrop`, `beforeChange`) before anything is sent.
//
// The scroll contract is the frame's: the frame stays mounted through a first load, an error and
// its retry, a fold, a refetch and a change from the change feed, so the strip never moves by
// itself. Loading more weeks at the left end keeps what is on screen where it was. The grid is
// an ARIA grid with one tab stop (a roving focus) the arrows move.
import {
  isVersionConflict,
  lookupOf,
  type PlannerOptions,
  type PlannerPreset,
  type Row,
} from "@jsudc/core";
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from "lucide-react";
import {
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import { tagColumnOptions } from "../kanban/cardTags.js";
import { cn } from "../lib/utils.js";
import { UdcLookupBatch, useLookupBatch } from "../lookup/batch.js";
import { lookupColor, lookupLabel } from "../lookup/label.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { badgeTone, isTone } from "../table/format.js";
import { EmptyState, ErrorState } from "../table/states.js";
import { useUdcNow } from "../time/clock.js";
import { useTimezone } from "../time/timezone.js";
import {
  addDays,
  type CivilDay,
  dayKey,
  dayOf,
  daysBetween,
  formatDay,
  parseDayKey,
} from "../time/zoned.js";
import { busyToast } from "../udc/busy.js";
import { useUdcAllRows, useUdcMutate } from "../udc/hooks.js";
import { useUiKit } from "../ui-kit/context.js";
import { usePlannerCornerLine } from "./cornerLine.js";
import { isPlannerDevelopment } from "./devWarn.js";
import { type PlannerDragPointer, registerPlannerDragStarter } from "./dnd.js";
import {
  PLANNER_DROP_ATTR,
  PLANNER_DROP_COLLECTION_ATTR,
  type PlannerDragOver,
  setPlannerDragSnapshot,
} from "./dragSnapshot.js";
import { usePlannerFolds, usePlannerUnplacedFold } from "./fold.js";
import { ROW_HEAD, SET_ROW_HEAD } from "./frameNames.js";
import {
  PLANNER_NARROW_BELOW,
  type PlannerCardDay,
  type PlannerChangeKind,
  type PlannerDropTarget,
  type PlannerHandle,
  type PlannerHostOptions,
  usePlannerHost,
} from "./host.js";
import {
  type PlannerLinkInput,
  type PlannerLinkMember,
  type PlannerLinkPort,
  type PlannerStrip,
  usePlannerLink,
  usePlannerLinkView,
} from "./link.js";
import {
  columnAt,
  dayAt,
  dayCardPlace,
  dayCards,
  dayOfValue,
  draggedDays,
  formatPlannerDayRange,
  inFocus,
  isWeekend,
  looseItemOf,
  monthRuns,
  NO_ROW,
  openingColumn,
  PLANNER_FOCUS_MAX_WEEKS,
  type PlannerCursor,
  type PlannerDayRange,
  type PlannerDragKind,
  type PlannerExtent,
  type PlannerItem,
  type PlannerLooseItem,
  type PlannerNavBar,
  type PlannerNavLayout,
  type PlannerNavLine,
  type PlannerRow,
  packBars,
  placeItems,
  plannerCursorAt,
  plannerDayKinds,
  plannerDayRangeDays,
  plannerDayWindow,
  plannerFilledRows,
  plannerFocusDays,
  plannerFocusExtent,
  plannerNavMove,
  plannerPanels,
  plannerPlacePatch,
  plannerRowFieldType,
  plannerRowsOf,
  plannerUndatedFilter,
  plannerWindow,
  plannerWindowFilter,
  rowKeysOf,
  toPlannerItems,
  weekRuns,
  windowCards,
  windowLast,
} from "./model.js";
import { usePlannerNarrow } from "./narrow.js";
import { PlannerDock } from "./PlannerDock.js";
import { PlannerDragCard, type PlannerDragPoint } from "./PlannerDragCard.js";
import {
  type PlannerDropToRequest,
  PlannerMoveToDialog,
  type PlannerMoveToRequest,
} from "./PlannerMoveTo.js";
import {
  type BarLook,
  type DrawnCard,
  type DrawnItem,
  navAttrs,
  PlannerBackdrop,
  PlannerCard,
  type PlannerCellFn,
  type PlannerDayColumn,
  PlannerDayHead,
  type PlannerDayHeadFn,
  type PlannerDayInfo,
  PlannerDayRangeHead,
  PlannerDayRangeRowView,
  PlannerDayRowView,
  type PlannerEmptyCellFn,
  PlannerGroupHead,
  PlannerHead,
  type PlannerHeadDrop,
  type PlannerHeadSource,
  PlannerRowView,
  type PlannerWeekCells,
} from "./PlannerParts.js";
import { PlannerRowHeadHandle } from "./PlannerRowHeadHandle.js";
import { PlannerUnplacedColumn } from "./PlannerUnplaced.js";
import { createPayloadDrag, hasPayloadTaker, startPayloadDrag } from "./payloadDrag.js";
import { trackPlannerPointer } from "./pointerDrag.js";
import { usePlannerRowHead } from "./rowHead.js";
import { ScrollFrame, type ScrollFrameHandle, ScrollFramePanel } from "./ScrollFrame.js";
import {
  chosenSpot,
  NO_PORT_PARTS,
  type PlannerPortParts,
  usePlannerPort,
} from "./usePlannerPort.js";
import { type PlannerUrlDays, usePlannerUrl } from "./usePlannerUrl.js";
import { usePlannerView } from "./usePlannerView.js";

/** The most weeks loading more may grow the strip to. */
const MAX_WEEKS = 156;
/** Within this many columns of an end, the strip loads more. */
const NEAR_END = 3;
const NO_ROWS: readonly Row[] = [];
const NO_DRAWN: readonly DrawnItem[] = [];
/** Days shown before a focus range's first day when the strip scrolls to it. */
const FOCUS_LEAD = 1;
/**
 * The Day preset's one column: the visible width after the row heads, at least
 * `--udc-planner-day-column-min` (16rem; `0px`: exactly that width, so a phone scrolls nothing
 * sideways — a bare `0` is no length in `max()`).
 */
const dayColumn = (rowHead: string) =>
  `max(var(--udc-planner-day-column-min, 16rem), calc(var(--udc-frame-visible-width, 52rem) - ${rowHead}))`;
/**
 * A day column of a Day range: `--udc-planner-day-column-width` (10rem) at least, wider when the
 * range's days fit the visible width (they share it); more of them scroll sideways.
 */
const dayRangeColumn = (days: number, rowHead: string) =>
  `max(var(--udc-planner-day-column-width, 10rem), calc((var(--udc-frame-visible-width, 52rem) - ${rowHead}) / ${Math.max(1, days)}))`;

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

/** What a drag takes: an item (with or without days), the row it is in, from where. */
interface DragSource {
  item: PlannerLooseItem;
  from: PlannerRow;
  kind: PlannerDragKind;
  /** A bar or card of the grid, or a card of a list (the unplaced column, a host's own). */
  origin: "grid" | "list";
  /** A card of a Day range: the column (0-based) it was taken from. */
  column?: number | undefined;
  /** The card the drag carries, a host source's (`usePlannerDraggable`'s `preview`). */
  preview?: (() => ReactNode) | undefined;
  /** What it is to another planner (`dragPayload`); `undefined`: nothing. */
  payload?: unknown;
}

/** A drag in progress: what is dragged, and where it would land now. */
interface DragState extends DragSource {
  to: PlannerDragOver;
  /** The item's days there. */
  first: CivilDay | null;
  last: CivilDay | null;
  /** It would change something. */
  moved: boolean;
  /** It moved and `canDrop` does not refuse it. */
  allowed: boolean;
  /** Out of this grid with a payload: another planner's now, or nobody's. */
  away?: boolean;
}

const sameDay = (a: CivilDay | null, b: CivilDay | null) =>
  a === null || b === null ? a === b : daysBetween(a, b) === 0;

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
  const { t, intlLocale, dateFormat } = useI18n();
  const { useToast, Button, Segmented } = useUiKit();
  const { toast } = useToast();
  const { timeZone } = useTimezone();
  const { schema, capabilities } = describe;
  const host = usePlannerHost(planner);
  // The narrow layout (M10): the planner's own width under the host's threshold.
  const rootRef = useRef<HTMLDivElement>(null);
  /** The grid and the unplaced column: what a dock shares the planner's height with. */
  const layoutRef = useRef<HTMLDivElement>(null);
  const narrowBelow =
    planner?.narrowBelow === false ? 0 : (planner?.narrowBelow ?? PLANNER_NARROW_BELOW);
  const narrow = usePlannerNarrow(rootRef, narrowBelow);
  const now = useUdcNow();
  const ownToday = dayOf(now, timeZone);

  // --- linked planners (`<UdcPlannerLink>`, R7) ----------------------------------------------
  // What holds for all of them (`shared`) takes the place of what is this planner's own: the
  // strip's options and its extent, today, the preset, the Day's days, the focus range. Without a
  // link `shared` is `null` and each is its own.
  const link = usePlannerLink();
  const shared = usePlannerLinkView(link);
  const [member, setMember] = useState<PlannerLinkMember | null>(null);
  /** Drawn from what the group shares (at once without a link, else before the first paint). */
  const joined = link === null || (member !== null && shared !== null);
  const strip: PlannerStrip = shared?.strip ?? opts;
  const today = shared?.today ?? ownToday;
  const todayKey = dayKey(today);

  // --- the preset and the window -------------------------------------------------------------
  const ownUrl = usePlannerUrl(opts, ownToday);
  /** The URL state the navigation writes: linked, the leader's. */
  const url = () => link?.leaderUrl() ?? ownUrl;
  /** Tell the host what was asked for: linked, the host of every planner. */
  const tell = (say: (host: PlannerHostOptions | undefined) => void) => {
    for (const h of link ? link.hosts() : [host.get()]) say(h);
  };
  // The host's preset (controlled) wins over the URL's, which is then neither read nor written.
  const hostPreset =
    planner?.preset !== undefined && ownUrl.presets.includes(planner.preset)
      ? planner.preset
      : null;
  const presetControlled = shared ? shared.presetControlled : hostPreset !== null;
  const wantedPreset = shared ? shared.preset : (hostPreset ?? ownUrl.preset);
  // A linked view without that preset stays on one it has.
  const preset: PlannerPreset = ownUrl.presets.includes(wantedPreset)
    ? wantedPreset
    : opts.default_preset;
  // The presets to switch between: linked, those the leader's view has as well.
  const commonPresets = shared
    ? ownUrl.presets.filter((p) => shared.presets.includes(p))
    : ownUrl.presets;
  const presets = commonPresets.includes(preset) ? commonPresets : [preset];
  /** The presets' switch, a day opened from the Week's head, `handle.setPreset`. */
  const setPreset = (p: PlannerPreset) => {
    if (!presets.includes(p)) return;
    if (!presetControlled) url().setPreset(p);
    tell((h) => h?.onPresetChange?.(p));
  };
  const isDay = preset === "day";
  // The Day's days: the host's range (its own filter) wins over the URL's.
  const hostFirst = planner?.dayRange ? parseDayKey(planner.dayRange.from) : null;
  const hostRange: PlannerUrlDays | null = hostFirst && {
    first: hostFirst,
    days: plannerDayRangeDays(hostFirst, parseDayKey(planner?.dayRange?.to ?? null)),
  };
  const hostControlled = shared ? shared.rangeControlled : hostRange !== null;
  const shownRange = shared?.range ?? hostRange ?? ownUrl.range;
  const shownDay = shownRange.first;
  const shownKey = dayKey(shownDay);
  const shownDays = shownRange.days;
  const [ownExtent, setOwnExtent] = useState<PlannerExtent>({ before: 0, after: 0 });
  const extent = shared?.extent ?? ownExtent;
  /**
   * Weeks at the ends, at least these many each. Absolute, so two linked planners that ask for
   * the same weeks in the same frame load them once.
   */
  const growTo = (before: number, after: number) => {
    const grow = (e: PlannerExtent) =>
      before <= e.before && after <= e.after
        ? e
        : { before: Math.max(e.before, before), after: Math.max(e.after, after) };
    if (link) link.setExtent(grow);
    else setOwnExtent(grow);
  };
  const growRef = useRef(growTo);
  growRef.current = growTo;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `today` is read through its key
  const weekWin = useMemo(
    () => plannerWindow(today, strip, extent),
    [todayKey, strip.weeks, strip.weeks_before, strip.week_starts_on, extent],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: the days are read through their keys
  const dayWin = useMemo(
    () => plannerDayWindow(shownDay, today, shownDays),
    [shownKey, todayKey, shownDays],
  );
  const win = isDay ? dayWin : weekWin;
  /** The Day over more than one day: a column per day. */
  const isRange = isDay && dayWin.days > 1;
  const weekFirstKey = dayKey(weekWin.first);
  // The Week's focus range (the host's own day filter): its days, marked and scrolled to. Its
  // key is what "a change" is: an inline object with the same days is none.
  const focusRange = shared ? shared.focusRange : planner?.focusRange;
  const focusFrom = focusRange?.from;
  const focusTo = focusRange?.to;
  const focus = useMemo(
    () =>
      isDay ? null : plannerFocusDays(focusFrom ? { from: focusFrom, to: focusTo ?? "" } : null),
    [isDay, focusFrom, focusTo],
  );
  const focusKey = focus ? `${dayKey(focus.first)}/${dayKey(focus.last)}` : null;
  const kinds = useMemo(() => plannerDayKinds(opts, schema), [opts, schema]);
  const listFilter = plannerWindowFilter(filter, opts, kinds, win, timeZone);
  const q = useUdcAllRows({
    collection,
    filter: listFilter,
    sort: [{ field: opts.start_field }],
    capabilities,
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
    // A linked planner lists the shared window, not first its own.
    enabled: joined,
  });

  // --- the Day's navigation: ‹ ›, "Today", a day of the Week's head -------------------------
  const rangeOf = (first: CivilDay, days: number): PlannerDayRange => ({
    from: dayKey(first),
    to: dayKey(addDays(first, Math.max(1, days) - 1)),
  });
  // The host's range and no handler: nothing could move it, so the controls are off.
  const dayNavLocked =
    hostControlled && !(shared ? shared.rangeHandled : planner?.onDayRangeChange !== undefined);
  const tellRange = (range: PlannerDayRange) => tell((h) => h?.onDayRangeChange?.(range));
  /** On (back) by the range's length: a day, or (5 days shown) 5 days. */
  const stepDays = (dir: 1 | -1) => {
    if (dayNavLocked) return;
    const next = rangeOf(addDays(shownDay, dir * dayWin.days), dayWin.days);
    if (!hostControlled) url().step(dir);
    tellRange(next);
  };
  /** Back to one day, today. */
  const goToday = () => {
    if (dayNavLocked) return;
    if (!hostControlled) url().setDay(today);
    tellRange(rangeOf(today, 1));
  };

  // --- the unplaced column's second list: the items with no day -------------------------------
  // The host's `unplaced: false` (a reader of their own row): no column for this render, no
  // undated query, and the window's no-value items drawn nowhere (not in a row of the grid).
  const unplacedHidden = planner?.unplaced === false;
  const unplacedOn = opts.unplaced?.enabled === true && !unplacedHidden;
  const undatedOn = unplacedOn && opts.unplaced?.undated === true;
  const unplacedSide = opts.unplaced?.side === "start" ? "start" : "end";
  const uq = useUdcAllRows({
    collection,
    filter: plannerUndatedFilter(filter, opts),
    sort: opts.title_field ? [{ field: opts.title_field }] : [],
    capabilities,
    enabled: undatedOn,
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
  });

  // --- writes in flight: the row as it will be, drawn where it was dropped --------------------
  const [pending, setPending] = useState<ReadonlyMap<string, Row>>(new Map());
  /** The ids of `pending` a drag's drop wrote (not "Move to…"): they keep the rows frozen. */
  const dragWrites = useRef(new Set<string>());
  /** A drag in progress (`beginDrag`). */
  const [drag, setDrag] = useState<DragState | null>(null);
  // `q.rows` is a new `[]` on every render while nothing is loaded: one empty list instead, so
  // nothing keyed by it (the lookups) starts over each render.
  const listed = q.rows.length > 0 ? q.rows : NO_ROWS;
  /** A payload over this planner or dropped on it, and the card of one dragged from it (R6). */
  const portParts = useRef<PlannerPortParts>(NO_PORT_PARTS);
  const outside = usePlannerPort(collection, link, win, portParts);
  const undatedListed = undatedOn && uq.rows.length > 0 ? uq.rows : NO_ROWS;
  const rows = useMemo(() => {
    if (pending.size === 0) return listed;
    const ids = new Set(listed.map((r) => r.__meta.id));
    const out = listed.map((r) => pending.get(r.__meta.id) ?? r);
    // An item placed from the undated list: drawn where it went until the window is listed.
    for (const [id, r] of pending) if (!ids.has(id)) out.push(r);
    return out;
  }, [listed, pending]);
  const hasDay = useCallback(
    (r: Row) => dayOfValue(r[opts.start_field], kinds.start, timeZone) !== null,
    [opts.start_field, kinds.start, timeZone],
  );
  const undatedRows = useMemo(
    () =>
      pending.size === 0
        ? undatedListed
        : undatedListed.map((r) => pending.get(r.__meta.id) ?? r).filter((r) => !hasDay(r)),
    [undatedListed, pending, hasDay],
  );
  const items = useMemo(
    () => toPlannerItems(rows, opts, kinds, timeZone),
    [rows, opts, kinds, timeZone],
  );
  const pendingIds = pending;

  // --- rows, labels, looks -------------------------------------------------------------------
  const lookupFields = useMemo(
    () => [opts.row_field, opts.color_field].filter((f): f is string => !!f),
    [opts.row_field, opts.color_field],
  );
  const lookupRows = useMemo(
    () => (undatedRows.length ? [...rows, ...undatedRows] : rows),
    [rows, undatedRows],
  );
  const lookups = useLookupBatch(lookupRows, schema, lookupFields);
  const rowEntry = lookups.get(opts.row_field);
  const hostRows = planner?.rows;
  const emptyLabel = opts.empty_label ?? t("APP", "PLANNER_EMPTY_ROW");
  const unplacedLabel = opts.unplaced?.label ?? emptyLabel;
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
  // With the column, the no-value items are in it, not in a row of the grid; with the host's
  // `unplaced: false`, nowhere.
  const noRowOff = unplacedOn || unplacedHidden;
  const gridRows = useMemo(
    () => (noRowOff ? plannerRows.filter((r) => r.key !== NO_ROW) : plannerRows),
    [noRowOff, plannerRows],
  );
  // What `onCount` and the toolbar report: the items the planner shows. The window's items (less
  // the no-value ones the host's switch hides) and, with the column's undated list, its items
  // (its query's total) — a folded column counts, folding hides. An item is counted once.
  const hiddenItems = useMemo(() => {
    if (!unplacedHidden) return 0;
    const drawn = new Set<string>();
    for (const [key, list] of placed) if (key !== NO_ROW) for (const i of list) drawn.add(i.id);
    return items.filter((i) => !drawn.has(i.id)).length;
  }, [unplacedHidden, placed, items]);
  const count = useMemo(() => {
    let shown = items.length - hiddenItems;
    let total = (q.total ?? items.length) - hiddenItems;
    if (undatedOn) {
      const ids = new Set(items.map((i) => i.id));
      const extra = undatedRows.filter((r) => !ids.has(r.__meta.id)).length;
      // Those of the list drawn elsewhere now (placed from it, or listed again with a day).
      const elsewhere = undatedListed.length - extra;
      shown += extra;
      total += uq.total == null ? extra : Math.max(extra, uq.total - elsewhere);
    }
    return { shown, total: Math.max(shown, total) };
  }, [items, hiddenItems, q.total, undatedOn, undatedRows, undatedListed, uq.total]);
  useEffect(() => {
    onCount({ shown: count.shown, total: count.total });
  }, [onCount, count.shown, count.total]);
  useEffect(() => () => onCount(null), [onCount]);
  const noRow = useMemo<PlannerRow>(
    () =>
      plannerRows.find((r) => r.key === NO_ROW) ?? {
        key: NO_ROW,
        value: null,
        raw: null,
        label: unplacedOn ? unplacedLabel : emptyLabel,
      },
    [plannerRows, unplacedOn, unplacedLabel, emptyLabel],
  );
  // `hideEmptyRows`: of the host's rows, only those with an item in the loaded window (the Week
  // with what the strip has loaded at its ends, the Day's day or days). The set is frozen while
  // a drag and the write of its drop last: no row vanishes under the pointer, none appears.
  const hideEmpty = planner?.hideEmptyRows === true && hostRows !== undefined;
  const frozen =
    drag !== null || outside.busy || [...pending.keys()].some((id) => dragWrites.current.has(id));
  const shownKeys = useRef<ReadonlySet<string> | null>(null);
  const shownRows = useMemo(
    () =>
      hideEmpty ? plannerFilledRows(gridRows, placed, frozen ? shownKeys.current : null) : gridRows,
    [hideEmpty, gridRows, placed, frozen],
  );
  if (!frozen) shownKeys.current = new Set(shownRows.map((r) => r.key));
  const panels = useMemo(
    () => plannerPanels(shownRows, planner?.groups, { hideEmptyGroups: hideEmpty }),
    [shownRows, planner?.groups, hideEmpty],
  );
  // "Move to…" offers every row, the hidden ones too: how an item gets to a free person.
  const movePanels = useMemo(
    () => (hideEmpty ? plannerPanels(gridRows, planner?.groups) : panels),
    [hideEmpty, gridRows, planner?.groups, panels],
  );
  const folds = usePlannerFolds({
    collection,
    folded: planner?.folded,
    onFoldedChange: planner?.onFoldedChange,
  });
  const unplacedFold = usePlannerUnplacedFold({
    collection,
    folded: planner?.unplacedFolded,
    onFoldedChange: planner?.onUnplacedFoldedChange,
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
    (item: Pick<PlannerLooseItem, "first" | "last">, title: string, look: BarLook) => {
      const base =
        !item.first || !item.last
          ? t("APP", "PLANNER_CARD_UNDATED", { title })
          : daysBetween(item.first, item.last) === 0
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
          focus: inFocus(focus, day),
        };
      }),
    [win, nonWorkingDay, focus],
  );
  // The backdrop is the same element for every row; rebuilt only when what it shades changes.
  const shadeKey = dayInfos.map((d) => (d.weekend || d.off ? "1" : "0")).join("") + focusKey;
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by what it draws
  const backdrop = useMemo(
    () => <PlannerBackdrop days={dayInfos} columns={win.days} />,
    [shadeKey, win.days, win.todayIndex],
  );
  const months = useMemo(() => monthRuns(win.first, win.days), [win]);
  const weeks = useMemo(
    () => weekRuns(win.first, win.days, strip.week_starts_on),
    [win, strip.week_starts_on],
  );

  // --- the frame: where it opens, loading more at the ends -----------------------------------
  const frame = useRef<ScrollFrameHandle>(null);
  // The keyboard's cursor (the grid's one tab stop) and whether to move the focus to it.
  const [cursor, setCursor] = useState<PlannerCursor | null>(null);
  const wantFocus = useRef(false);
  /** The bar a pending focus waits for (after "Move to…"), and until when. */
  const focusBar = useRef<{ id: string; until: number } | null>(null);
  // Where the strip opens (and goes back to on a reset): the focus range when the window holds
  // it, else today.
  const focusColumn = focus ? daysBetween(weekWin.first, focus.first) : -1;
  const focusShown = focusColumn >= 0 && focusColumn < weekWin.days;
  const initialColumn = isDay
    ? 0
    : focusShown
      ? Math.max(0, focusColumn - FOCUS_LEAD)
      : openingColumn(weekWin, strip.today_offset_days);
  // Weeks added at the left: the strip moves right by as many columns, so what was on screen
  // stays there (before the paint).
  const lastFirst = useRef(weekWin.first);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the first day changes
  useLayoutEffect(() => {
    const added = daysBetween(weekWin.first, lastFirst.current);
    lastFirst.current = weekWin.first;
    if (added <= 0 || isDay) return;
    // The keyboard's cursor stays on its day.
    setCursor((c) => (c && c.column >= 0 ? { ...c, column: c.column + added } : c));
    const el = frame.current?.element;
    // Linked: the link keeps every planner on the group's day (below).
    if (!el || link) return;
    el.scrollLeft += added * (frame.current?.controller.columnWidthPx() ?? 0);
  }, [weekFirstKey]);

  // The link: joined on mount, told on every commit what this planner has and which strip it
  // drew. The first commit draws the planner's own; joining draws the shared one before the paint.
  const linkInput: PlannerLinkInput = {
    collection,
    strip: {
      weeks: opts.weeks,
      weeks_before: opts.weeks_before,
      week_starts_on: opts.week_starts_on,
      today_offset_days: opts.today_offset_days,
      load_weeks: opts.load_weeks,
      day_width: opts.day_width,
    },
    presets: ownUrl.presets,
    today: ownToday,
    timeZone,
    url: { preset: ownUrl.preset, ...ownUrl.range },
    preset: hostPreset,
    dayRange: hostRange,
    dayRangeHandled: planner?.onDayRangeChange !== undefined,
    focusRange: planner?.focusRange ?? null,
    rowHeadWidth: planner?.rowHeadWidth ?? null,
    rowHeadResize: planner?.rowHeadResize !== undefined,
  };
  const adoptRowHead = useRef<(px: number | null) => void>(() => {});
  const linkNow = useRef({ input: linkInput, url: ownUrl });
  linkNow.current = { input: linkInput, url: ownUrl };
  useLayoutEffect(() => {
    if (!link) return;
    const port: PlannerLinkPort = {
      root: () => rootRef.current,
      controller: () => frame.current?.controller ?? null,
      host: host.get,
      url: () => linkNow.current.url,
      adoptRowHead: (px) => adoptRowHead.current(px),
    };
    const own = link.join(port, linkNow.current.input);
    setMember(own);
    return () => {
      link.leave(own);
      setMember(null);
    };
  }, [link, host.get]);
  useLayoutEffect(() => {
    if (!link || !member) return;
    link.update(
      member,
      linkInput,
      shared && {
        strip: isDay ? `day ${shownKey} ${win.days}` : "weeks",
        first: win.first,
        open: initialColumn,
        openSeq: shared.openSeq,
      },
    );
  });
  // After the link knows its frame (above): the row heads' width, one for all.
  const rowHead = usePlannerRowHead({
    collection,
    planner,
    host: host.get,
    narrow,
    rootRef,
    controller: () => frame.current?.controller ?? null,
    link,
    member,
  });
  adoptRowHead.current = rowHead.adopt;
  const rowHeadSet = link !== null || rowHead.on;
  const rowHeadWidth = rowHeadSet ? SET_ROW_HEAD : ROW_HEAD;
  // biome-ignore lint/correctness/useExhaustiveDependencies: told after what it shares changed
  useEffect(() => {
    if (member) link?.settled();
  }, [link, member, shared, planner?.rowHeadWidth]);
  /** The frame a command scrolls: this planner's, or (in a hidden tab) a linked one's. */
  const scroller = () => (link ? link.scroller(member) : (frame.current?.controller ?? null));

  // The focus range: on a change of its days (not on every render), the weeks that hold it are
  // loaded — the same `extent` scrolling to an end grows, so the listing stays one query per
  // window — and then the strip scrolls to it. After that the strip is the person's.
  // `seen`: the range last scrolled to (its key); `wanted`: the one waiting for the window to hold
  // it. Linked, one for the group.
  const ownFocus = useRef<{ seen: string | null; wanted: string | null }>({
    seen: null,
    wanted: null,
  });
  const focusState = link ? link.focus : ownFocus.current;
  const focusWarned = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on a change of the range's days
  useLayoutEffect(() => {
    if (!joined || focusKey === focusState.seen) return;
    // Linked, "none" is also a range whose planner left: the link forgets one its host took away.
    if (link && !focus) return;
    focusState.seen = focusKey;
    focusState.wanted = null;
    if (!focus) return;
    const need = plannerFocusExtent(weekWin, focus);
    if (need === "far") {
      if (!focusWarned.current && isPlannerDevelopment()) {
        focusWarned.current = true;
        console.warn(
          `[jsudc] planner.focusRange ${focusKey} starts more than ${PLANNER_FOCUS_MAX_WEEKS} weeks outside the loaded window (${dayKey(weekWin.first)} – ${dayKey(windowLast(weekWin))}): the Week does not follow it.`,
        );
      }
      return;
    }
    focusState.wanted = focusKey;
    if (need.before > 0 || need.after > 0) {
      growTo(extent.before + need.before, extent.after + need.after);
    }
  }, [focusKey, joined]);
  // Declared after the left end's shift above, so the scroll to the range comes last.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the window or the range changes
  useLayoutEffect(() => {
    if (!joined || focusKey === null || focusState.wanted !== focusKey || !focusShown) return;
    focusState.wanted = null;
    // Kept pending while the content is too narrow to put it at the start, until the person
    // scrolls (the controller's rule for where the strip opens).
    scroller()?.reset(Math.max(0, focusColumn - FOCUS_LEAD));
  }, [focusKey, weekFirstKey, weekWin.days, joined]);

  const growing = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the strip has its new days
  useEffect(() => {
    growing.current = false;
  }, [win.days]);
  const loadWeeks = strip.load_weeks;
  const totalWeeks = strip.weeks + extent.before + extent.after;
  const onPositionChange = useCallback(
    (p: { column: number; left: number }) => {
      if (loadWeeks <= 0 || isDay) return;
      const el = frame.current?.element;
      const colPx = frame.current?.controller.columnWidthPx() ?? 0;
      if (!el || colPx <= 0) return;
      const visible = Math.ceil(el.clientWidth / colPx);
      const grow = Math.min(loadWeeks, MAX_WEEKS - totalWeeks);
      // One growth at a time: the next waits until the strip has its new days.
      if (grow <= 0 || growing.current) return;
      if (p.column <= NEAR_END) {
        growing.current = true;
        growRef.current(extent.before + grow, extent.after);
      } else if (p.column + visible >= win.days - NEAR_END) {
        growing.current = true;
        growRef.current(extent.before, extent.after + grow);
      }
    },
    [loadWeeks, totalWeeks, extent, win.days, isDay],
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

  /** The grid and the unplaced column's undated list, listed again. */
  const relist = () => Promise.all([q.refetch(), undatedOn ? uq.refetch() : null]);

  /**
   * Place an item: a drop (on a row and a day, or on the column) or "Move to…". The patch, the
   * host's answer (`beforeChange`), then the write — or, `"handled"`, both lists again.
   */
  const place = (args: {
    item: PlannerLooseItem;
    from: PlannerRow;
    to: PlannerRow | null;
    first: CivilDay | null;
    last: CivilDay | null;
    kind: PlannerChangeKind;
    via: "drag" | "move-to";
    /** Dropped on the row's head: `first` and `last` are `null`, the item's days stay. */
    rowHead?: boolean;
  }) => {
    const { item, from, to } = args;
    const patch = plannerPlacePatch({
      item,
      opts,
      kinds,
      rowKind,
      from,
      to,
      first: args.first,
      last: args.last,
      timeZone,
    });
    if (Object.keys(patch).length === 0) return;
    const first = args.first ?? item.first;
    const last = args.last ?? item.last ?? first;
    const id = item.id;
    if (args.via === "drag") dragWrites.current.add(id);
    else dragWrites.current.delete(id);
    setPending((m) => new Map(m).set(id, { ...item.row, ...patch } as Row));
    host
      .ask({
        row: item.row,
        kind: args.kind,
        patch,
        fromRow: from.value,
        toRow: to ? to.value : null,
        day: first ? dayKey(first) : "",
        lastDay: last ? dayKey(last) : "",
        ...(args.rowHead ? { rowHead: true } : {}),
        via: args.via,
      })
      .then(async (out) => {
        if ("skip" in out) {
          // `"handled"`: the host wrote it (a server action): the grid and the column are
          // listed again.
          if (out.skip === "handled") {
            await relist();
          }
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
      .finally(() => {
        dragWrites.current.delete(id);
        setPending((m) => {
          const n = new Map(m);
          n.delete(id);
          return n;
        });
      });
  };

  // --- the drag ------------------------------------------------------------------------------
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  /** Where the pointer is, and what moves the carried card there (while there is one). */
  const dragPoint = useRef<PlannerDragPoint>({ x: 0, y: 0 });
  const moveDragCard = useRef<(() => void) | null>(null);
  const carryTo = (at: PlannerDragPoint) => {
    dragPoint.current = at;
    moveDragCard.current?.();
  };
  const suppressClick = useRef(false);
  /**
   * The click that ends a drag is not a click on the bar (a finger's comes later than a mouse's:
   * after the touch ends).
   */
  const ignoreClick = (touch: boolean) => {
    suppressClick.current = true;
    setTimeout(
      () => {
        suppressClick.current = false;
      },
      touch ? 600 : 0,
    );
  };
  const rowsByKey = useMemo(
    () => new Map([...gridRows.map((r) => [r.key, r] as const), [NO_ROW, noRow] as const]),
    [gridRows, noRow],
  );
  const rowsRef = useRef(rowsByKey);
  rowsRef.current = rowsByKey;
  const placeRef = useRef(place);
  placeRef.current = place;

  const canDrag = useCallback(
    (row: Row) => {
      if (readOnly) return false;
      const fn = host.get()?.canDrag;
      return fn ? fn(row) !== false : true;
    },
    [readOnly, host],
  );

  const stripLeft = () => {
    const body = frame.current?.element?.querySelector('[data-testid="scroll-frame-row-body"]');
    return body ? body.getBoundingClientRect().left : 0;
  };
  /**
   * The column of `days` (from `first`) under the pointer: a Day range's day cell there, else by
   * its x.
   */
  const columnUnder = (
    hit: Element | null | undefined,
    x: number,
    { first, days }: { first: CivilDay; days: number },
  ) => {
    if (isRange) {
      const cell = hit?.closest?.("[data-planner-day]");
      const d =
        cell && frame.current?.element?.contains(cell)
          ? parseDayKey(cell.getAttribute("data-planner-day"))
          : null;
      const c = d ? daysBetween(first, d) : -1;
      if (c >= 0 && c < days) return c;
    }
    return columnAt(x - stripLeft(), frame.current?.controller.columnWidthPx() ?? 0, days);
  };

  /** Start a drag of `src` at `pointer`: the pointer's moves, the target, the drop. */
  const beginDrag = (pointer: Omit<PlannerDragPointer, "button">, src: DragSource) => {
    const el = frame.current?.element;
    if (!el || readOnly) return;
    const doc = el.ownerDocument;
    const startX = pointer.clientX;
    const days = { first: win.first, days: win.days };
    const first0 = win.first;
    // The Day on one day (a drop changes the row only), or over a range (a column per day).
    const day = isDay && !isRange;
    const range = isRange;
    const { item, from, kind, origin } = src;
    const startColumn =
      src.column ??
      columnAt(startX - stripLeft(), frame.current?.controller.columnWidthPx() ?? 0, days.days);
    // Dragged out of this grid it is a payload, when some planner on the page may take it.
    const carried = { payload: src.payload, from: outside.port, link };
    const out =
      kind === "move" && src.payload !== undefined && hasPayloadTaker(carried)
        ? createPayloadDrag(doc, carried)
        : null;
    /** Over neither the grid nor a target of this planner's own drag. */
    const isAway = () => {
      const hit = doc.elementFromPoint?.(last.x, last.y) as Element | null | undefined;
      const dropEl = hit?.closest?.(`[${PLANNER_DROP_ATTR}]`);
      return (
        dropEl?.getAttribute(PLANNER_DROP_COLLECTION_ATTR) !== collection &&
        !(hit && layoutRef.current?.contains(hit))
      );
    };
    let last: PlannerDragPoint = { x: startX, y: pointer.clientY };
    // A row's head is a target of a move (`rowHeadDrop`), not of a resize; the strip then rests
    // under a pointer over the heads.
    const headDrop = kind === "move" && host.get()?.rowHeadDrop === true;
    const auto = frame.current?.edgeAutoScroll({ vertical: true, restOnInset: headDrop }) ?? null;

    const ask = (target: PlannerDropTarget) => host.get()?.canDrop?.(item.row, target) !== false;

    const target = (): DragState => {
      const hit = doc.elementFromPoint?.(last.x, last.y) as Element | null;
      const prev = dragRef.current;
      // A drop target of this planner's drag: the unplaced column, a host's own.
      const dropEl = hit?.closest?.(`[${PLANNER_DROP_ATTR}]`);
      if (
        dropEl &&
        kind === "move" &&
        dropEl.getAttribute(PLANNER_DROP_COLLECTION_ATTR) === collection
      ) {
        const patch = plannerPlacePatch({
          item,
          opts,
          kinds,
          rowKind,
          from,
          to: null,
          first: null,
          last: null,
          timeZone,
        });
        const moved = Object.keys(patch).length > 0;
        const allowed =
          moved &&
          ask({ rowValue: null, day: item.first ? dayKey(item.first) : "", unplaced: true });
        return {
          ...src,
          to: { type: "unplaced", id: dropEl.getAttribute(PLANNER_DROP_ATTR) ?? "" },
          first: item.first,
          last: item.last,
          moved,
          allowed,
        };
      }
      const rowEl = hit?.closest?.("[data-planner-row]");
      let key = rowEl && el.contains(rowEl) ? rowEl.getAttribute("data-planner-row") : null;
      let head =
        headDrop && key !== null && hit?.closest?.('[data-testid="scroll-frame-row-head"]') != null;
      if (key === null && origin === "grid") {
        // Between two rows it stays on the last one — on its head, if it was there.
        const over = prev?.to?.type === "row" ? prev.to : null;
        key = over ? over.key : from.key;
        head = over?.head === true;
      }
      // A resize stays in its row.
      if (key !== null && kind !== "move") key = from.key;
      const toRow = key !== null ? rowsRef.current.get(key) : undefined;
      if (key === null || !toRow) {
        return {
          ...src,
          to: null,
          first: item.first,
          last: item.last,
          moved: false,
          allowed: false,
        };
      }
      if (head) {
        // This row, on the item's own days (none, for an item with no day).
        const moved = key !== from.key;
        const allowed =
          moved &&
          ask({
            rowValue: toRow.value,
            rowHead: true,
            day: item.first ? dayKey(item.first) : "",
          });
        return {
          ...src,
          to: { type: "row", key, head: true },
          first: item.first,
          last: item.last,
          moved,
          allowed,
        };
      }
      let first = item.first;
      let lastDay = item.last;
      // canDrop's day: the bar's first day there; in a Day range, the column's day.
      let askDay: CivilDay | null = null;
      if (!day) {
        const col = columnUnder(hit, last.x, days);
        if (range) askDay = dayAt({ first: first0 }, col);
        if (origin === "grid" && item.first && item.last) {
          const d = draggedDays(item as PlannerItem, kind, col - startColumn);
          first = d.first;
          lastDay = d.last;
        } else if (item.first && item.last) {
          // A card of a list: its first day goes to the day under the pointer.
          const shift = daysBetween(item.first, dayAt({ first: first0 }, col));
          first = addDays(item.first, shift);
          lastDay = addDays(item.last, shift);
        } else {
          first = dayAt({ first: first0 }, col);
          lastDay = first;
        }
      } else if (!item.first) {
        // The Day preset places an item with no day on its day.
        first = shownDay;
        lastDay = shownDay;
      }
      const moved = key !== from.key || !sameDay(first, item.first) || !sameDay(lastDay, item.last);
      const dropDay = askDay ?? first;
      const allowed = moved && ask({ rowValue: toRow.value, day: dropDay ? dayKey(dropDay) : "" });
      return { ...src, to: { type: "row", key }, first, last: lastDay, moved, allowed };
    };
    const publish = (d: DragState | null) =>
      setPlannerDragSnapshot(
        d ? { collection, id: item.id, over: d.to, moved: d.moved, allowed: d.allowed } : null,
      );
    const update = (moved: boolean) => {
      const away = out !== null && isAway();
      if (away) out.update(last, moved);
      else out?.leave();
      const next: DragState = away
        ? {
            ...src,
            to: null,
            first: item.first,
            last: item.last,
            moved: false,
            allowed: false,
            away,
          }
        : target();
      const prev = dragRef.current;
      if (
        prev &&
        prev.away === next.away &&
        JSON.stringify(prev.to) === JSON.stringify(next.to) &&
        sameDay(prev.first, next.first) &&
        sameDay(prev.last, next.last) &&
        prev.allowed === next.allowed
      ) {
        return;
      }
      dragRef.current = next;
      setDrag(next);
      // Away, the payload's drag says where it is.
      if (!away) publish(next);
    };
    trackPlannerPointer(doc, pointer, {
      start: (at) => {
        last = at;
        dragPoint.current = at;
        el.setAttribute("data-dragging", "");
      },
      move: (at, moved) => {
        last = at;
        if (moved) {
          carryTo(at);
          auto?.update(at.x, at.y);
        }
        update(moved);
      },
      hold: holdTouch,
      end: ({ commit, started, touch }) => {
        auto?.stop();
        el.removeAttribute("data-dragging");
        const d = dragRef.current;
        out?.finish(commit && d?.away === true);
        dragRef.current = null;
        setDrag(null);
        publish(null);
        if (!started) return;
        ignoreClick(touch);
        if (!commit || !d?.allowed || !d.to) return;
        const to = d.to.type === "row" ? rowsRef.current.get(d.to.key) : null;
        if (d.to.type === "row" && !to) return;
        const rowHead = d.to.type === "row" && d.to.head === true;
        // The unplaced column and a row's head leave the item's days as they are.
        const daysToo = d.to.type === "row" && !rowHead;
        placeRef.current({
          item: d.item,
          from: d.from,
          to: to ?? null,
          first: daysToo ? d.first : null,
          last: daysToo ? d.last : null,
          kind: d.kind === "move" ? "move" : "resize",
          via: "drag",
          rowHead,
        });
      },
    });
  };

  // --- payloads for other planners (R6) ------------------------------------------------------
  /** What an item, or a row, is to another planner; `undefined`: nothing. */
  const payloadOf = useCallback((row: Row) => host.get()?.dragPayload?.(row), [host]);
  const rowPayloadOf = (row: PlannerRow) => host.get()?.rowDragPayload?.(row);
  /** What is dragged for its payload alone: an item that cannot be moved here, or a whole row. */
  const [carrying, setCarrying] = useState<{ item?: string; row?: string } | null>(null);
  /** The card of a payload: the host's, else its name. */
  const payloadCard = (payload: unknown, name: string) => () => {
    const draw = host.get()?.renderDragPayload;
    return draw ? draw(payload) : <span className="udc-planner-payload-card">{name}</span>;
  };
  const beginPayload = (
    pointer: Omit<PlannerDragPointer, "button">,
    payload: unknown,
    of: { item?: string; row?: string },
    card: () => ReactNode,
  ) => {
    const doc = rootRef.current?.ownerDocument;
    if (!doc) return;
    startPayloadDrag(doc, pointer, {
      payload,
      from: outside.port,
      link,
      card,
      onStart: () => setCarrying(of),
      onEnd: (touch) => {
        setCarrying(null);
        ignoreClick(touch);
      },
      hold: holdTouch,
    });
  };
  /** A press on an item: moved here, carried out with its payload, or both. */
  const beginItem = (pointer: Omit<PlannerDragPointer, "button">, src: DragSource) => {
    const { row, id } = src.item;
    const payload = src.kind === "move" ? payloadOf(row) : undefined;
    if (canDrag(row)) beginDrag(pointer, { ...src, payload });
    else if (payload !== undefined) {
      beginPayload(
        pointer,
        payload,
        { item: id },
        src.preview ?? payloadCard(payload, titleOf(row)),
      );
    }
  };
  const beginRef = useRef(beginItem);
  beginRef.current = beginItem;
  /**
   * A finger holds an item (the touch drag is armed): the planner's own `touchmove` listener —
   * not passive, on its root before any touch starts, so the browser waits for it — keeps the
   * page from scrolling. Nothing else changes for touch: a swipe scrolls as before.
   */
  const touchDrag = useRef(false);
  const holdTouch = (held: boolean) => {
    touchDrag.current = held;
    // The heads that scroll sideways on their own do not follow it either.
    if (held) frame.current?.controller.dropPress();
  };
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onTouchMove = (ev: TouchEvent) => {
      if (touchDrag.current && ev.cancelable) ev.preventDefault();
    };
    root.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => root.removeEventListener("touchmove", onTouchMove);
  }, []);

  const onBarPointerDown = useCallback(
    (
      e: ReactPointerEvent<HTMLElement>,
      item: PlannerItem,
      from: PlannerRow,
      kind: PlannerDragKind,
    ) => {
      if (e.button !== 0) return;
      beginRef.current(e, { item, from, kind, origin: "grid" });
    },
    [],
  );

  /** The row an item of a list is taken from: its first row of the grid, else the no-value row. */
  const fromRowOf = useCallback(
    (row: Row): PlannerRow => {
      const known = new Set([...rowsRef.current.keys()].filter((k) => k !== NO_ROW));
      const key = rowKeysOf(row, opts.row_field, known)[0] ?? NO_ROW;
      return rowsRef.current.get(key) ?? rowsRef.current.get(NO_ROW) ?? noRow;
    },
    [opts.row_field, noRow],
  );

  // A host's own element starts this planner's drag (`usePlannerDraggable`).
  useEffect(
    () =>
      registerPlannerDragStarter(collection, (pointer, row, preview) => {
        if (pointer.button !== 0) return;
        const item = looseItemOf(row, opts, kinds, timeZone);
        beginRef.current(pointer, {
          item,
          from: fromRowOf(row),
          kind: "move",
          origin: "list",
          preview,
        });
      }),
    [collection, opts, kinds, timeZone, fromRowOf],
  );
  useEffect(() => () => setPlannerDragSnapshot(null), []);

  // What a payload's drag reads of this planner.
  portParts.current = {
    host: host.get,
    layout: () => layoutRef.current,
    spotAt: (hit, at) => {
      const rowEl = hit.closest?.("[data-planner-row]");
      if (!rowEl || !frame.current?.element?.contains(rowEl)) return null;
      const key = rowEl.getAttribute("data-planner-row") ?? "";
      const row = rowsRef.current.get(key);
      if (!row) return null;
      const rowValue = row.value;
      const head = hit.closest('[data-testid="scroll-frame-row-head"]') !== null;
      if (head && host.get()?.rowHeadDrop === true) {
        return {
          over: { type: "row", key, head: true },
          target: { rowValue, rowHead: true, day: "" },
        };
      }
      const day = isDay && !isRange ? shownDay : dayAt(win, columnUnder(hit, at.x, win));
      return { over: { type: "row", key }, target: { rowValue, day: dayKey(day) } };
    },
    autoScroll: () =>
      frame.current?.edgeAutoScroll({
        vertical: true,
        restOnInset: host.get()?.rowHeadDrop === true,
      }) ?? null,
    relist,
    fail,
    carryTo,
  };

  const onItemClick = useCallback(
    (row: Row) => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      onActiveRowChange?.(row);
      onRowActivate?.(row);
    },
    [onActiveRowChange, onRowActivate],
  );
  const onBarClick = useCallback((item: PlannerItem) => onItemClick(item.row), [onItemClick]);

  // --- "Move to…" and an item's menu ---------------------------------------------------------
  const [moveReq, setMoveReq] = useState<PlannerMoveToRequest | PlannerDropToRequest | null>(null);
  /**
   * Where the focus goes once the "Move to…" dialog has closed: a place of the grid, or the
   * element that had it (the host's, `handle.openMoveTo`).
   */
  const focusAfterMove = useRef<PlannerCursor | HTMLElement | null>(null);
  const applyFocusAfterMove = () => {
    const next = focusAfterMove.current;
    if (!next) return;
    focusAfterMove.current = null;
    if (next instanceof HTMLElement) {
      next.focus();
      return;
    }
    wantFocus.current = true;
    // Only that bar: until the write puts it in its row (`beforeChange` is awaited), the line's
    // other bars are not where the focus goes. Given up after a while (a refused write).
    focusBar.current = next.bar ? { id: next.bar, until: Date.now() + 5000 } : null;
    setCursor(next);
  };
  const [menu, setMenu] = useState<string | null>(null);
  const openMoveTo = useCallback(
    (item: PlannerLooseItem, from: PlannerRow) => {
      if (!canDrag(item.row)) return;
      setMenu(null);
      setMoveReq({ item, from, title: titleOf(item.row) });
    },
    [canDrag, titleOf],
  );
  const moveTo = readOnly ? undefined : openMoveTo;
  /** The element that has the focus: it gets it back when the dialog closes. */
  const focused = () => {
    const active = rootRef.current?.ownerDocument.activeElement;
    return active instanceof HTMLElement && active !== document.body ? active : null;
  };
  /** `handle.openMoveTo`: a row of the host's own list, taken from the row it has, or from none. */
  const openMoveToRow = (row: Row) => {
    if (!canDrag(row)) return;
    setMenu(null);
    setMoveReq({
      item: looseItemOf(row, opts, kinds, timeZone),
      from: fromRowOf(row),
      title: titleOf(row),
      opener: focused(),
    });
  };
  /** `handle.openDropTo`: a payload's drop, chosen in the same dialog. */
  const openDropTo: PlannerHandle["openDropTo"] = (payload, o) => {
    if (!outside.port.takes()) return;
    setMenu(null);
    setMoveReq({ payload, title: o?.title, opener: focused() });
  };
  /**
   * A payload without a pointer (`onPayloadMenu`). `id`: from the item's menu, which is closing;
   * the item has the focus first, so that is where a dialog the host opens gives it back.
   */
  const tellPayload = useCallback(
    (payload: unknown, id?: string) => {
      if (id !== undefined) {
        for (const el of rootRef.current?.querySelectorAll<HTMLElement>(
          "button.udc-planner-bar[data-id]",
        ) ?? []) {
          if (el.dataset.id === id) {
            el.focus();
            break;
          }
        }
      }
      host.get()?.onPayloadMenu?.(payload);
    },
    [host],
  );
  /**
   * The dialog closes: the focus to `next` once it has let it go (its focus trap would pull it
   * back in, then drop it on <body> as it unmounts). The kit's `onCloseAutoFocus` is the moment;
   * a kit without it, a moment later.
   */
  const focusOnClose = (next: PlannerCursor | HTMLElement | null) => {
    focusAfterMove.current = next;
    if (next) window.setTimeout(() => applyFocusAfterMove(), 60);
  };
  const onMenuChange = useCallback(
    (item: Pick<PlannerLooseItem, "id">, _row: PlannerRow | null, open: boolean) =>
      setMenu(open ? item.id : null),
    [],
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
  const cardsByRow = useMemo(() => {
    const out = new Map<string, DrawnCard[]>();
    if (!isDay) return out;
    for (const [key, list] of drawnByRow) {
      out.set(
        key,
        isRange
          ? windowCards(list, win, (i) => titleOf(i.row))
          : dayCards(list, shownDay, (i) => titleOf(i.row)),
      );
    }
    return out;
  }, [isDay, isRange, win, drawnByRow, shownDay, titleOf]);
  /** A Day range: each row's cards per day column (an item in each column it covers). */
  const columnsByRow = useMemo(() => {
    const out = new Map<string, DrawnItem[][]>();
    if (!isRange) return out;
    for (const [key, list] of drawnByRow) {
      out.set(
        key,
        Array.from({ length: win.days }, (_, i) =>
          dayCards(list, dayAt(win, i), (item) => titleOf(item.row)),
        ),
      );
    }
    return out;
  }, [isRange, win, drawnByRow, titleOf]);
  const previewFor = (key: string): DrawnItem | null => {
    if (!drag?.allowed || drag.to?.type !== "row" || drag.to.key !== key) return null;
    // Over the head no day is chosen: the head says it (`data-drop`).
    if (drag.to.head) return null;
    if (!drag.first || !drag.last) return null;
    return { ...drag.item, first: drag.first, last: drag.last, preview: true };
  };

  const hostOpts: PlannerHostOptions | undefined = planner;
  const dock = planner?.dock;
  // Narrow with a dock: the grid and the dock at their full heights, one scroll over both.
  const stacked = narrow && dock !== undefined;
  const counts = new Map(
    gridRows.map((r) => [
      r.key,
      (isDay ? cardsByRow.get(r.key) : drawnByRow.get(r.key))?.length ?? 0,
    ]),
  );

  // The items of the grid's rows per day of the window (`renderDayHead`'s `count`): each item
  // once (an item in two rows has the same days), the unplaced column's not.
  const dayCounts = useMemo(() => {
    const out = new Array<number>(win.days + 1).fill(0);
    if (!planner?.renderDayHead) return out;
    const seen = new Set<string>();
    for (const r of gridRows) {
      for (const i of drawnByRow.get(r.key) ?? NO_DRAWN) {
        if (seen.has(i.id)) continue;
        seen.add(i.id);
        const from = Math.max(0, daysBetween(win.first, i.first));
        const to = Math.min(win.days - 1, daysBetween(win.first, i.last));
        if (to < from) continue;
        out[from] = (out[from] ?? 0) + 1;
        out[to + 1] = (out[to + 1] ?? 0) - 1;
      }
    }
    for (let k = 1; k < out.length; k++) out[k] = (out[k] ?? 0) + (out[k - 1] ?? 0);
    return out;
  }, [planner?.renderDayHead, gridRows, drawnByRow, win]);
  const renderDayHead = hostOpts?.renderDayHead;
  const dayHead: PlannerDayHeadFn | undefined = renderDayHead
    ? (d, column) =>
        renderDayHead(d.key, {
          preset,
          today: d.today,
          weekend: d.weekend,
          off: d.off,
          count: dayCounts[column] ?? 0,
          focused: d.focus === true,
        })
    : undefined;
  const renderWeekHead = hostOpts?.renderWeekHead;
  const weekHead = renderWeekHead
    ? (w: (typeof weeks)[number], label: string) =>
        renderWeekHead(
          {
            week: w.week,
            year: w.year,
            first: dayKey(addDays(win.first, w.column)),
            last: dayKey(addDays(win.first, w.column + w.span - 1)),
          },
          {
            label,
            current: win.todayIndex >= w.column && win.todayIndex < w.column + w.span,
          },
        )
    : undefined;
  // An empty day cell's text (the Day): the host's, else the view's; none while loading.
  const renderEmptyCell = hostOpts?.renderEmptyCell;
  const emptyCellLabel = opts.empty_cell_label ?? null;
  const emptyCell: PlannerEmptyCellFn | undefined =
    isDay && !q.isLoading && (renderEmptyCell || emptyCellLabel)
      ? (info, row) =>
          renderEmptyCell
            ? renderEmptyCell(info.key, row, {
                preset,
                today: info.today,
                weekend: info.weekend,
                off: info.off,
                label: emptyCellLabel,
              })
            : emptyCellLabel
      : undefined;

  // A day of one row, as the host dresses it: the Day's cells, the Week's boxes.
  const cellProps = hostOpts?.cellProps;
  const hostCell = useMemo<PlannerCellFn | undefined>(
    () =>
      cellProps &&
      ((info, row) =>
        cellProps(info.key, row, {
          preset,
          today: info.today,
          weekend: info.weekend,
          off: info.off,
        })),
    [cellProps, preset],
  );

  // The unplaced column's lists.
  const datedUnplaced = useMemo<DrawnCard[]>(() => {
    if (!unplacedOn) return [];
    const list = drawnByRow.get(NO_ROW) ?? [];
    if (!isDay) return list;
    // A Day range: one column for the whole range, its items each once.
    return isRange
      ? windowCards(list, win, (i) => titleOf(i.row))
      : dayCards(list, shownDay, (i) => titleOf(i.row));
  }, [unplacedOn, drawnByRow, isDay, isRange, win, shownDay, titleOf]);
  const undatedCards = useMemo<DrawnCard[] | null>(
    () =>
      undatedOn
        ? undatedRows.map((row) => ({
            id: row.__meta.id,
            row,
            first: null,
            last: null,
            pending: pendingIds.has(row.__meta.id) || undefined,
          }))
        : null,
    [undatedOn, undatedRows, pendingIds],
  );

  // --- the keyboard: one tab stop the arrows move --------------------------------------------
  const headOff = planner?.head === false;
  const navLines = useMemo<PlannerNavLine[]>(() => {
    const out: PlannerNavLine[] = headOff ? [] : [{ kind: "head", key: "head" }];
    for (const p of panels) {
      if (p.group) out.push({ kind: "group", key: `group:${p.group.key}`, group: p.group.key });
      if (p.group && folds.folded.has(p.group.key)) continue;
      for (const r of p.rows) out.push({ kind: "row", key: `row:${r.key}`, row: r.key });
    }
    return out;
  }, [panels, folds.folded, headOff]);
  const layout = useMemo<PlannerNavLayout>(() => {
    const cache = new Map<string, PlannerNavBar[]>();
    const barsOf = (line: PlannerNavLine): PlannerNavBar[] => {
      if (line.kind !== "row") return [];
      const hit = cache.get(line.row);
      if (hit) return hit;
      const bars: PlannerNavBar[] = isRange
        ? (columnsByRow.get(line.row) ?? []).flatMap((cards, column) =>
            cards.map((c, i) => ({ id: c.id, column, span: 1, line: i })),
          )
        : isDay
          ? (cardsByRow.get(line.row) ?? []).map((c, i) => ({
              id: c.id,
              column: i,
              span: 1,
              line: 0,
            }))
          : packBars(drawnByRow.get(line.row) ?? NO_DRAWN, win, opts.label_days).bars.map((b) => ({
              id: b.item.id,
              column: b.column,
              span: b.span,
              line: b.line,
            }));
      cache.set(line.row, bars);
      return bars;
    };
    return {
      lines: navLines,
      barsOf,
      columnsOf: (line) =>
        line.kind === "group"
          ? 1
          : isDay && !isRange
            ? line.kind === "row"
              ? Math.max(1, barsOf(line).length)
              : 1
            : win.days,
    };
  }, [navLines, isDay, isRange, cardsByRow, columnsByRow, drawnByRow, win, opts.label_days]);

  // The cursor as it can be drawn now: on a line that is there (a folded row: its group's
  // head), in the line's columns, on a bar that is there.
  const effCursor = useMemo<PlannerCursor>(() => {
    const firstRow = navLines.find((l) => l.kind === "row") ?? navLines[0];
    const fallback = (): PlannerCursor =>
      firstRow
        ? plannerCursorAt(
            layout,
            firstRow,
            isDay && !isRange ? 0 : Math.max(0, Math.min(win.days - 1, win.todayIndex)),
          )
        : { line: "head", column: 0, bar: null };
    if (!cursor) return fallback();
    let line = navLines.find((l) => l.key === cursor.line);
    if (!line && cursor.line.startsWith("row:")) {
      const key = cursor.line.slice(4);
      const panel = panels.find((p) => p.rows.some((r) => r.key === key));
      if (panel?.group) line = navLines.find((l) => l.key === `group:${panel.group?.key}`);
    }
    if (!line) return fallback();
    if (line.kind === "group") return { line: line.key, column: cursor.column, bar: null };
    const bars = layout.barsOf(line);
    const bar = cursor.bar ? bars.find((b) => b.id === cursor.bar) : undefined;
    if (bar) {
      // A Day range draws an item in each of its columns: the one at the cursor's column, else
      // (it moved) its first one there is.
      if (isRange && !bars.some((b) => b.id === bar.id && b.column === cursor.column)) {
        return { line: line.key, column: bar.column, bar: bar.id };
      }
      return { line: line.key, column: cursor.column, bar: bar.id };
    }
    return plannerCursorAt(layout, line, cursor.column);
  }, [cursor, navLines, layout, panels, isDay, isRange, win.days, win.todayIndex]);

  /** The element the cursor is on (the frame's `data-nav-*` marks). */
  const cursorElement = useCallback((c: PlannerCursor): HTMLElement | null => {
    const el = frame.current?.element;
    if (!el) return null;
    // A bar's element: the one at the cursor's column when the item is drawn more than once
    // (a card per day of a Day range), else its only one.
    let barNode: HTMLElement | null = null;
    for (const node of el.querySelectorAll<HTMLElement>("[data-nav-line]")) {
      if (node.getAttribute("data-nav-line") !== c.line) continue;
      if (c.line.startsWith("group:")) return node;
      const bar = node.getAttribute("data-nav-bar");
      const atColumn = node.getAttribute("data-nav-col") === String(c.column);
      if (c.bar !== null) {
        if (bar !== c.bar) continue;
        if (atColumn) return node;
        barNode ??= node;
      } else if (bar === null && atColumn) {
        return node;
      }
    }
    return barNode;
  }, []);

  /** Keep the focused column in view sideways (the frame's controller), and the line down. */
  const reveal = useCallback(
    (node: HTMLElement, column: number) => {
      const f = frame.current;
      const el = f?.element;
      if (!f || !el) return;
      if ((!isDay || isRange) && column >= 0) {
        const colPx = f.controller.columnWidthPx();
        const head = el.querySelector<HTMLElement>('[data-testid="scroll-frame-row-head"]');
        const room = el.clientWidth - (head?.offsetWidth ?? 0);
        const visible = colPx > 0 ? Math.max(1, Math.floor(room / colPx)) : 1;
        const at = f.position().column;
        if (column < at) f.scrollToColumn(column);
        else if (column > at + visible - 1) f.scrollToColumn(column - visible + 1);
      }
      const box = el.getBoundingClientRect();
      const headH =
        el.querySelector<HTMLElement>('[data-testid="scroll-frame-head"]')?.offsetHeight ?? 0;
      const r = node.getBoundingClientRect();
      if (r.top < box.top + headH) el.scrollTop -= box.top + headH - r.top + 4;
      else if (r.bottom > box.bottom) el.scrollTop += r.bottom - box.bottom + 4;
    },
    [isDay, isRange],
  );

  useLayoutEffect(() => {
    if (!wantFocus.current) return;
    const waitFor = focusBar.current;
    if (waitFor && effCursor.bar !== waitFor.id) {
      if (Date.now() > waitFor.until) {
        focusBar.current = null;
        wantFocus.current = false;
      }
      return;
    }
    const node = cursorElement(effCursor);
    if (!node) return;
    focusBar.current = null;
    wantFocus.current = false;
    reveal(node, effCursor.column);
    node.focus({ preventScroll: true });
  });

  const onGridFocus = (e: ReactFocusEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    // A card's host controls (`renderCardActions`): the cursor goes to (stays on) their card.
    const actions = target.closest?.('[data-testid="planner-card-actions"]');
    const node = actions
      ? actions.parentElement?.querySelector('[data-testid="planner-card"][data-nav-line]')
      : target.closest?.("[data-nav-line]");
    if (!node || !e.currentTarget.contains(node)) return;
    const line = node.getAttribute("data-nav-line") ?? "";
    const column = line.startsWith("group:")
      ? effCursor.column
      : Number(node.getAttribute("data-nav-col") ?? 0);
    const bar = node.getAttribute("data-nav-bar");
    // The bar the cursor is on already: its column (where along the bar) is kept.
    if (line === effCursor.line && bar !== null && bar === effCursor.bar) return;
    if (line === effCursor.line && column === effCursor.column && bar === effCursor.bar) return;
    setCursor({ line, column, bar });
  };

  const itemOf = (rowKey: string, id: string): PlannerLooseItem | undefined =>
    (drawnByRow.get(rowKey) ?? []).find((i) => i.id === id);

  const onGridKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (dragRef.current || carrying || e.altKey || e.defaultPrevented) return;
    const node = (e.target as HTMLElement).closest?.("[data-nav-line]");
    if (!node || node !== e.target) return;
    const line = node.getAttribute("data-nav-line") ?? "";
    const barId = node.getAttribute("data-nav-bar");
    const moveKey = !e.ctrlKey && !e.metaKey && (e.key === "m" || e.key === "M");
    const menuKey = e.key === "ContextMenu" || (e.shiftKey && e.key === "F10");
    if ((moveKey || menuKey) && line.startsWith("row:") && host.get()?.onPayloadMenu) {
      // R6: a row head with a payload, and an item that has one and no "Move to…" of its own.
      const row = rowsRef.current.get(line.slice(4));
      const item = barId ? itemOf(line.slice(4), barId) : undefined;
      const payload = item
        ? canDrag(item.row)
          ? undefined
          : payloadOf(item.row)
        : row && node.getAttribute("role") === "rowheader"
          ? rowPayloadOf(row)
          : undefined;
      if (payload !== undefined) {
        e.preventDefault();
        tellPayload(payload);
        return;
      }
    }
    if (barId && line.startsWith("row:")) {
      const rowKey = line.slice(4);
      const item = itemOf(rowKey, barId);
      const from = rowsRef.current.get(rowKey);
      if (item && from && moveTo && moveKey) {
        e.preventDefault();
        moveTo(item, from);
        return;
      }
      if (item && moveTo && menuKey) {
        e.preventDefault();
        if (canDrag(item.row)) setMenu(item.id);
        return;
      }
    }
    const res = plannerNavMove(layout, effCursor, e.key, {
      ctrl: e.ctrlKey || e.metaKey,
      day: isDay,
    });
    if (!res) return;
    e.preventDefault();
    wantFocus.current = true;
    focusBar.current = null;
    if ("stepDay" in res) {
      stepDays(res.stepDay);
      setCursor({ ...effCursor });
      return;
    }
    setCursor(res.cursor);
  };

  const cellName = useCallback(
    (row: PlannerRow, column: number) => {
      const day = formatDay(addDays(win.first, Math.max(0, column)), intlLocale, {
        dateStyle: "full",
      });
      return t("APP", "PLANNER_CELL", {
        row: row.label,
        day: dayInfos[column]?.focus ? t("APP", "PLANNER_DAY_FOCUS", { day }) : day,
      });
    },
    [win, intlLocale, t, dayInfos],
  );
  const cellLabel = (row: PlannerRow) => (column: number) => cellName(row, column);
  const weekCells = useMemo<PlannerWeekCells | undefined>(
    () => (hostCell && !isDay ? { of: hostCell, days: dayInfos, name: cellName } : undefined),
    [hostCell, isDay, dayInfos, cellName],
  );
  const focusAt = useCallback((column: number) => dayInfos[column]?.focus === true, [dayInfos]);

  /** The item being dragged: moved here, or carried out for its payload alone. */
  const dragId = drag?.item.id ?? carrying?.item ?? null;
  const hasPayloadMenu = planner?.onPayloadMenu !== undefined;
  const tellItem = useMemo(
    () =>
      hasPayloadMenu
        ? (i: Pick<PlannerLooseItem, "id" | "row">) => tellPayload(payloadOf(i.row), i.id)
        : undefined,
    [hasPayloadMenu, tellPayload, payloadOf],
  );
  const hasPayloads = planner?.dragPayload !== undefined;
  const carriesPayload = useMemo(
    () => (hasPayloads ? (row: Row) => payloadOf(row) !== undefined : undefined),
    [hasPayloads, payloadOf],
  );
  const beginRow = (e: ReactPointerEvent<HTMLElement>, row: PlannerRow) => {
    const payload = e.button === 0 ? rowPayloadOf(row) : undefined;
    if (payload !== undefined) {
      beginPayload(e, payload, { row: row.key }, payloadCard(payload, row.label));
    }
  };
  const beginRowRef = useRef(beginRow);
  beginRowRef.current = beginRow;
  // The same object for a row while nothing of it changes: the Week's rows are memoized.
  const headSources = useRef(new Map<string, { row: PlannerRow; source: PlannerHeadSource }>());
  const headSourceOf = (row: PlannerRow): PlannerHeadSource | undefined => {
    if (rowPayloadOf(row) === undefined) return undefined;
    const dragging = carrying?.row === row.key;
    const had = headSources.current.get(row.key);
    if (
      had?.row === row &&
      had.source.dragging === dragging &&
      had.source.menu === hasPayloadMenu
    ) {
      return had.source;
    }
    const source: PlannerHeadSource = {
      onPointerDown: (e) => beginRowRef.current(e, row),
      dragging,
      menu: hasPayloadMenu,
    };
    headSources.current.set(row.key, { row, source });
    return source;
  };

  // --- a card (the Day's, the column's) -------------------------------------------------------
  const renderCard = (
    c: DrawnCard,
    placement: "day" | "unplaced",
    row: PlannerRow | null,
    tab: boolean,
    nav?: Record<string, unknown>,
    /** The Day's column the card is in (0-based), `undefined` in the unplaced column. */
    column?: number,
  ) => {
    const title = titleOf(c.row);
    const look = lookOf(c.row);
    const movable = !c.preview && canDrag(c.row);
    const carries = !c.preview && payloadOf(c.row) !== undefined;
    const onPayload = carries ? tellItem : undefined;
    const from = row ?? fromRowOf(c.row);
    const item: PlannerLooseItem = { id: c.id, row: c.row, first: c.first, last: c.last };
    const columnDay = column !== undefined ? dayAt(win, column) : null;
    const day: PlannerCardDay | null =
      columnDay && c.first && c.last
        ? { day: dayKey(columnDay), ...dayCardPlace({ first: c.first, last: c.last }, columnDay) }
        : null;
    return (
      <PlannerCard
        key={`${c.id}${c.preview ? ":preview" : ""}`}
        day={day}
        item={c}
        placement={placement}
        plannerRow={row}
        title={title}
        look={look}
        ariaLabel={ariaLabelOf(c, title, look)}
        draggable={movable || carries}
        dragSource={!c.preview && dragId === c.id}
        active={activeRowId === c.id}
        tab={tab}
        nav={nav}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          beginRef.current(e, {
            item,
            from,
            kind: "move",
            origin: placement === "day" ? "grid" : "list",
            column: placement === "day" ? column : undefined,
          });
        }}
        onClick={() => onItemClick(c.row)}
        renderCard={hostOpts?.renderCard}
        renderBar={hostOpts?.renderBar}
        cardProps={hostOpts?.cardProps}
        renderCardActions={hostOpts?.renderCardActions}
        menuOpen={menu === c.id}
        onMenuChange={
          (moveTo && movable) || onPayload ? (open) => onMenuChange(c, row, open) : undefined
        }
        onMoveTo={moveTo && movable ? () => moveTo(item, from) : undefined}
        onPayload={onPayload && (() => onPayload(c))}
      />
    );
  };

  // --- a host's own toolbar: what it shows, and the controls (`handle`) -----------------------
  /** The Week's "Today" (the corner's button): the strip to today, smoothly. */
  const scrollToToday = () =>
    scroller()?.scrollToColumn(openingColumn(weekWin, strip.today_offset_days), {
      behavior: "smooth",
    });
  const dayLabel = isDay
    ? isRange
      ? formatPlannerDayRange(win.first, windowLast(win), intlLocale, dateFormat)
      : formatDay(shownDay, intlLocale, { dateStyle: "full" })
    : null;
  const getView = usePlannerView({
    shown: {
      preset,
      presets,
      days: isDay ? rangeOf(win.first, win.days) : null,
      label: dayLabel,
      navLocked: isDay && dayNavLocked,
    },
    win,
    todayOffsetDays: strip.today_offset_days,
    rowHead: rowHeadWidth,
    controller: () => frame.current?.controller ?? null,
    ready: joined,
    tell: (view) => host.get()?.onViewChange?.(view),
  });
  const controls = {
    setPreset,
    today: () => (isDay ? goToday() : scrollToToday()),
    step: (dir: 1 | -1) => {
      if (isDay) {
        stepDays(dir);
        return;
      }
      const f = scroller();
      if (!f) return;
      f.scrollToColumn(Math.max(0, f.position().column + dir * 7), { behavior: "smooth" });
    },
    openMoveTo: openMoveToRow,
    openDropTo,
  };
  const controlsRef = useRef(controls);
  controlsRef.current = controls;
  useImperativeHandle(
    planner?.handle,
    () => ({
      getView,
      setPreset: (p) => controlsRef.current.setPreset(p),
      today: () => controlsRef.current.today(),
      step: (dir) => controlsRef.current.step(dir),
      openMoveTo: (row) => controlsRef.current.openMoveTo(row),
      openDropTo: (payload, o) => controlsRef.current.openDropTo(payload, o),
    }),
    [getView],
  );

  /** The card the drag carries (a host source's `preview`). */
  const dragCard = drag
    ? (drag.preview?.() ??
      (drag.away ? payloadCard(drag.payload, titleOf(drag.item.row))() : undefined))
    : outside.carried?.card();

  const frameStyle = {
    "--udc-frame-row-height": "var(--udc-planner-line-height, 2.25rem)",
  } as CSSProperties;

  const onDayOpen = hostOpts?.onDayOpen
    ? (day: string) => host.get()?.onDayOpen?.(day)
    : presets.includes("day") && !dayNavLocked
      ? (day: string) => {
          const d = parseDayKey(day);
          if (!d) return;
          // The Day on that one day: the URL's, or (the host's range) the preset only; the host's
          // preset (controlled) is asked for through `onPresetChange`.
          if (hostControlled) setPreset("day");
          else if (presetControlled) {
            url().setDay(d);
            setPreset("day");
          } else {
            url().openDay(d);
            tell((h) => h?.onPresetChange?.("day"));
          }
          tellRange(rangeOf(d, 1));
        }
      : undefined;

  const foldOnHover = hostOpts?.cornerFold === "on-hover";
  const renderCorner = hostOpts?.renderCorner;
  usePlannerCornerLine(renderCorner !== undefined && !headOff, () => scroller()?.element ?? null);
  const cornerToday = !isDay && hostOpts?.cornerToday !== false;
  const cornerButtons = (
    <div
      className="udc-planner-corner"
      data-fold={foldOnHover ? "on-hover" : undefined}
      // Over the host's content, at the corner's top end.
      data-over={renderCorner ? "" : undefined}
    >
      {groupKeys.length > 0 ? (
        <button
          type="button"
          data-testid="planner-fold-all"
          className={cn(
            "udc-planner-corner-button udc-planner-fold-all",
            foldOnHover && "udc-planner-reveal",
          )}
          aria-label={t("APP", allFolded ? "PLANNER_UNFOLD_ALL" : "PLANNER_FOLD_ALL")}
          title={t("APP", allFolded ? "PLANNER_UNFOLD_ALL" : "PLANNER_FOLD_ALL")}
          onClick={() => folds.setAll(groupKeys, !allFolded)}
        >
          {allFolded ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
        </button>
      ) : null}
      {cornerToday ? (
        <button
          type="button"
          data-testid="planner-today"
          className="udc-planner-corner-button udc-planner-today-button"
          title={t("APP", "PLANNER_GO_TODAY")}
          // Narrow: the icon alone in the narrow corner, named as the word was.
          aria-label={narrow ? t("APP", "PLANNER_TODAY") : undefined}
          onClick={scrollToToday}
        >
          <CalendarCheck aria-hidden />
          {narrow ? null : t("APP", "PLANNER_TODAY")}
        </button>
      ) : null}
    </div>
  );
  const headScroll = hostOpts?.rowHeadScroll === true;
  /** What scrolls with the row heads: the host's. The library's buttons stay in place. */
  const corner = renderCorner ? (
    <div className="udc-planner-corner-host" data-testid="planner-corner-host">
      {renderCorner({ narrow, preset })}
    </div>
  ) : headScroll ? undefined : (
    cornerButtons
  );
  const cornerFixed = renderCorner
    ? groupKeys.length > 0 || cornerToday
      ? cornerButtons
      : undefined
    : headScroll
      ? cornerButtons
      : undefined;

  const toolbar =
    (presets.length > 1 || isDay) && hostOpts?.toolbar !== false ? (
      <div data-testid="planner-toolbar" className="udc-planner-toolbar">
        {isDay ? (
          <>
            <Button
              size="sm"
              data-testid="planner-day-today"
              disabled={dayNavLocked || undefined}
              onClick={goToday}
            >
              {t("APP", "PLANNER_TODAY")}
            </Button>
            <div className="udc:flex udc:items-center">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={
                  isRange
                    ? t("APP", "PLANNER_PREV_DAYS", { n: win.days })
                    : t("APP", "PLANNER_PREV_DAY")
                }
                data-testid="planner-day-prev"
                disabled={dayNavLocked || undefined}
                onClick={() => stepDays(-1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={
                  isRange
                    ? t("APP", "PLANNER_NEXT_DAYS", { n: win.days })
                    : t("APP", "PLANNER_NEXT_DAY")
                }
                data-testid="planner-day-next"
                disabled={dayNavLocked || undefined}
                onClick={() => stepDays(1)}
              >
                <ChevronRight />
              </Button>
            </div>
            <h2 className="udc-planner-toolbar-label" data-testid="planner-day-label">
              {dayLabel}
            </h2>
          </>
        ) : null}
        {presets.length > 1 ? (
          <Segmented<PlannerPreset>
            className="udc:ml-auto"
            aria-label={t("APP", "PLANNER_PRESETS")}
            data-testid="planner-presets"
            value={preset}
            onChange={setPreset}
            options={presets.map((p) => ({
              value: p,
              testId: `planner-preset-${p}`,
              label: t("APP", p === "day" ? "PLANNER_PRESET_DAY" : "PLANNER_PRESET_WEEKS"),
            }))}
          />
        ) : null}
      </div>
    ) : null;

  const navRowKey = effCursor.line.startsWith("row:") ? effCursor.line.slice(4) : null;
  const renderGroupHead = hostOpts?.renderGroupHead;
  const dayInfo = dayInfos[0];

  const scrollFrame = (
    <ScrollFrame
      ref={frame}
      columns={win.days}
      linked={link !== null}
      rowHeadSet={rowHeadSet}
      columnWidth={
        isDay
          ? isRange
            ? dayRangeColumn(win.days, rowHeadWidth)
            : dayColumn(rowHeadWidth)
          : strip.day_width
      }
      initialColumn={initialColumn}
      // A Day range opens at its first day each time it moves (a single day has one column).
      resetKey={
        isRange
          ? `${collection}\u0000${preset}\u0000${shownKey}\u0000${win.days}`
          : `${collection}\u0000${preset}`
      }
      aria-label={t("APP", "TAB_PLANNER")}
      aria-rowcount={shownRows.length + (headOff ? 0 : isDay ? 1 : 3)}
      data-testid="planner-frame"
      data-preset={preset}
      data-label-days={opts.label_days}
      data-corner={renderCorner ? "host" : undefined}
      className="udc-planner-frame"
      style={frameStyle}
      // One tab stop inside the grid (the roving focus), not the grid itself.
      tabIndex={-1}
      onKeyDown={onGridKeyDown}
      onFocus={onGridFocus}
      onPositionChange={onPositionChange}
      corner={headOff ? undefined : corner}
      cornerFixed={headOff ? undefined : cornerFixed}
      rowHeadScroll={headScroll}
      pan={hostOpts?.pan}
      head={
        headOff ? undefined : isRange ? (
          <PlannerDayRangeHead
            days={dayInfos}
            tabColumn={effCursor.line === "head" ? effCursor.column : null}
            dayHead={dayHead}
          />
        ) : isDay ? (
          dayInfo ? (
            <PlannerDayHead day={dayInfo} tab={effCursor.line === "head"} dayHead={dayHead} />
          ) : null
        ) : (
          <PlannerHead
            months={months}
            weeks={weeks}
            days={dayInfos}
            onDayOpen={onDayOpen}
            tabColumn={effCursor.line === "head" ? effCursor.column : null}
            dayHead={dayHead}
            weekHead={weekHead}
          />
        )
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
                  collection={collection}
                  tab={effCursor.line === `group:${panel.group.key}`}
                  onToggle={() => folds.set(panel.group?.key ?? "", !folded)}
                  content={
                    renderGroupHead
                      ? (rowsLabel) =>
                          panel.group
                            ? renderGroupHead(panel.group, {
                                folded,
                                rowCount: panel.rows.length,
                                itemCount: panel.rows.reduce(
                                  (n, r) => n + (counts.get(r.key) ?? 0),
                                  0,
                                ),
                                rowsLabel,
                              })
                            : null
                      : undefined
                  }
                />
              ) : undefined
            }
          >
            {panel.rows.map((r) => {
              const navLine = `row:${r.key}`;
              const rowCursor =
                navRowKey === r.key ? { column: effCursor.column, bar: effCursor.bar } : null;
              const preview = previewFor(r.key);
              const over = drag?.moved && drag.to?.type === "row" && drag.to.key === r.key;
              const onHead = over && drag.to?.type === "row" && drag.to.head === true;
              const refused = over && !onHead && !drag.allowed;
              const headDrop: PlannerHeadDrop | undefined = onHead
                ? drag.allowed
                  ? "allowed"
                  : "refused"
                : undefined;
              const rowHead = hostOpts?.renderRowHead
                ? (row: PlannerRow, ctx: { count: number }) =>
                    hostOpts.renderRowHead?.(row, {
                      ...ctx,
                      count: counts.get(row.key) ?? 0,
                      narrow,
                    })
                : undefined;
              if (isRange) {
                const perDay = columnsByRow.get(r.key) ?? [];
                const columns: PlannerDayColumn[] = dayInfos.map((info, i) => {
                  const own = perDay[i] ?? [];
                  const covers =
                    preview &&
                    daysBetween(preview.first, info.day) >= 0 &&
                    daysBetween(info.day, preview.last) >= 0;
                  return { info, cards: covers ? [...own, preview] : own };
                });
                return (
                  <PlannerDayRangeRowView
                    key={r.key === NO_ROW ? "\u0000none" : r.key}
                    row={r}
                    columns={columns}
                    count={counts.get(r.key) ?? 0}
                    navLine={navLine}
                    cursor={rowCursor}
                    cellLabel={cellLabel(r)}
                    renderRowHead={rowHead}
                    refused={refused}
                    headDrop={headDrop}
                    drop={outside.rows.get(r.key)}
                    headSource={headSourceOf(r)}
                    empty={emptyCell}
                    cell={hostCell}
                    card={(c, column, _i, tab) =>
                      renderCard(
                        c,
                        "day",
                        r,
                        tab,
                        c.preview ? undefined : navAttrs(navLine, column, c.id),
                        column,
                      )
                    }
                  />
                );
              }
              if (isDay) {
                const own = cardsByRow.get(r.key) ?? [];
                const cards: DrawnCard[] = preview ? [...own, preview] : own;
                return (
                  <PlannerDayRowView
                    key={r.key === NO_ROW ? "\u0000none" : r.key}
                    row={r}
                    day={dayInfo}
                    cards={cards}
                    navLine={navLine}
                    cursor={rowCursor}
                    cellLabel={cellLabel(r)(0)}
                    renderRowHead={rowHead}
                    refused={refused}
                    headDrop={headDrop}
                    drop={outside.rows.get(r.key)}
                    headSource={headSourceOf(r)}
                    empty={emptyCell}
                    cell={hostCell}
                    card={(c, i, tab) =>
                      renderCard(
                        c,
                        "day",
                        r,
                        tab,
                        c.preview ? undefined : navAttrs(navLine, i, c.id),
                        0,
                      )
                    }
                  />
                );
              }
              const own = drawnByRow.get(r.key) ?? NO_DRAWN;
              return (
                <PlannerRowView
                  key={r.key === NO_ROW ? "\u0000none" : r.key}
                  row={r}
                  items={preview ? [...own, preview] : own}
                  window={win}
                  labelDays={opts.label_days}
                  backdrop={backdrop}
                  dragId={dragId}
                  activeRowId={activeRowId}
                  titleOf={titleOf}
                  lookOf={lookOf}
                  ariaLabelOf={ariaLabelOf}
                  canDrag={canDrag}
                  onBarPointerDown={onBarPointerDown}
                  onBarClick={onBarClick}
                  renderBar={hostOpts?.renderBar}
                  barProps={hostOpts?.barProps}
                  renderRowHead={rowHead}
                  refused={refused}
                  headDrop={headDrop}
                  drop={outside.rows.get(r.key)}
                  headSource={headSourceOf(r)}
                  navLine={navLine}
                  cursor={rowCursor}
                  cellLabel={rowCursor ? cellLabel(r) : undefined}
                  focusAt={focusKey ? focusAt : undefined}
                  cells={weekCells}
                  menuId={menu}
                  onMenuChange={onMenuChange}
                  onMoveTo={moveTo}
                  carries={carriesPayload}
                  onPayload={tellItem}
                />
              );
            })}
          </ScrollFramePanel>
        );
      })}
    </ScrollFrame>
  );
  /** A drag from here, or of a payload over here. */
  const dragOn = drag !== null || carrying !== null || outside.over;
  const grid = (
    <>
      {scrollFrame}
      {rowHead.handle ? <PlannerRowHeadHandle handle={rowHead.handle} inert={dragOn} /> : null}
    </>
  );

  return (
    <UdcLookupBatch value={lookups}>
      <div
        ref={rootRef}
        className={cn(
          "udc-planner udc:flex udc:min-h-0 udc:flex-1 udc:flex-col",
          stacked && "udc:overflow-y-auto",
        )}
        data-testid="planner"
        data-narrow={narrow || undefined}
        data-dock={dock ? "" : undefined}
        data-linked={link ? "" : undefined}
        data-bar-edge={hostOpts?.barEdge === "inside" ? "inside" : undefined}
        data-card-menu={hostOpts?.cardMenuRoom === "title-line" ? "title-line" : undefined}
        data-preset={preset}
        data-from={dayKey(win.first)}
        data-days={win.days}
        data-today={todayKey}
        data-dragging={dragOn ? "" : undefined}
      >
        {toolbar}
        <AllRowsStatus result={q} />
        {q.error ? (
          <div className="udc:border-b udc:border-border" data-testid="planner-error">
            <ErrorState error={q.error} onRetry={() => void q.refetch()} />
          </div>
        ) : null}
        {filtered && !q.isFetching && items.length - hiddenItems === 0 && !q.error ? (
          <div className="udc:border-b udc:border-border">
            <EmptyState collection={collection} filtered onClear={onClearFilters} />
          </div>
        ) : null}
        {unplacedOn ? (
          // `side: start`: the column is the layout's first child, before the row heads (the
          // right in a right-to-left document: the flex row follows the direction).
          <div
            ref={layoutRef}
            className={cn(
              "udc-planner-layout udc:relative udc:flex udc:gap-2",
              stacked ? "udc:flex-none" : "udc:min-h-0 udc:flex-1",
            )}
            data-testid="planner-layout"
            data-unplaced-side={unplacedSide}
          >
            {unplacedSide === "end" ? (
              <div className="udc-planner-grid udc:relative udc:min-w-0 udc:flex-1">{grid}</div>
            ) : null}
            <PlannerUnplacedColumn
              collection={collection}
              side={unplacedSide}
              label={unplacedLabel}
              folded={unplacedFold.folded}
              onFold={unplacedFold.set}
              dated={datedUnplaced}
              undated={undatedCards}
              undatedTotal={undatedOn ? uq.total : null}
              undatedError={undatedOn ? uq.error : null}
              onRetryUndated={() => void uq.refetch()}
              card={(c, tab) => renderCard(c, "unplaced", null, tab)}
              sections={hostOpts?.unplacedSections ?? opts.unplaced?.sections !== false}
              renderHead={hostOpts?.renderUnplacedHead}
              foldButton={hostOpts?.unplacedFoldButton}
              narrow={narrow}
            />
            {unplacedSide === "start" ? (
              <div className="udc-planner-grid udc:relative udc:min-w-0 udc:flex-1">{grid}</div>
            ) : null}
          </div>
        ) : (
          <div
            ref={layoutRef}
            className={cn(
              "udc-planner-layout udc:relative",
              stacked ? "udc:flex-none" : "udc:min-h-0 udc:flex-1",
            )}
          >
            {grid}
          </div>
        )}
        {dock ? (
          <PlannerDock collection={collection} dock={dock} narrow={narrow} layoutRef={layoutRef} />
        ) : null}
        {dragCard !== null && dragCard !== undefined && dragCard !== false ? (
          <PlannerDragCard at={dragPoint} move={moveDragCard}>
            {dragCard}
          </PlannerDragCard>
        ) : null}
        <PlannerMoveToDialog
          request={moveReq}
          panels={movePanels}
          unplacedLabel={unplacedOn ? unplacedLabel : (hostOpts?.moveToUnplaced?.label ?? null)}
          hasEnd={!!opts.end_field && moveReq !== null && "item" in moveReq}
          defaultDay={isDay ? shownDay : today}
          days={isRange ? dayInfos.map((d) => d.day) : undefined}
          canDrop={(target) =>
            moveReq === null
              ? false
              : "item" in moveReq
                ? host.get()?.canDrop?.(moveReq.item.row, target) !== false
                : outside.port.allows(moveReq.payload, target)
          }
          onCancel={() => {
            focusOnClose(moveReq?.opener ?? null);
            setMoveReq(null);
          }}
          onConfirm={(choice) => {
            const req = moveReq;
            setMoveReq(null);
            if (!req) return;
            if (!("item" in req)) {
              const { to } = choice;
              outside.port.drop(
                req.payload,
                chosenSpot(to?.key ?? null, {
                  rowValue: to?.value ?? null,
                  day: to && choice.first ? dayKey(choice.first) : "",
                  ...(to ? {} : { unplaced: true }),
                }),
                null,
              );
              focusOnClose(req.opener);
              return;
            }
            const { item, from } = req;
            const first = choice.first;
            const last = choice.last;
            const sameLength =
              !item.first || !item.last || !first || !last
                ? true
                : daysBetween(first, last) === daysBetween(item.first, item.last);
            placeRef.current({
              item,
              from,
              to: choice.to,
              first: choice.to ? first : null,
              last: choice.to ? last : null,
              kind: sameLength ? "move" : "resize",
              via: "move-to",
            });
            // The focus: back to the host's element that opened it; else after the item to where
            // it went; taken off everybody, on the day of the grid the item was on.
            const row = choice.to ?? from;
            const day = choice.to ? first : item.first;
            const column = day ? daysBetween(win.first, day) : -1;
            const inGrid = choice.to !== null || (from.key !== NO_ROW && column < win.days);
            focusOnClose(
              req.opener
                ? req.opener
                : day && inGrid
                  ? {
                      line: `row:${row.key}`,
                      column: isRange
                        ? Math.max(0, Math.min(win.days - 1, column))
                        : isDay
                          ? 0
                          : Math.max(0, column),
                      bar: choice.to ? item.id : null,
                    }
                  : null,
            );
          }}
          onCloseAutoFocus={(e) => {
            if (!focusAfterMove.current) return;
            e.preventDefault();
            applyFocusAfterMove();
          }}
        />
      </div>
    </UdcLookupBatch>
  );
}
