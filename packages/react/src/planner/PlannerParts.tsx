// The planner's drawing (J8b, J8c): the head's three lines (the Day's one), a row of the strip
// with its packed bars (the Day's with its cards side by side), a bar, a card, an item's menu,
// a group's head. The data, the writes, the drag and the keyboard are `PlannerRenderer`'s; the
// parts carry the roving focus's tab stop and its `data-nav-*` marks.
import type { ColumnColor, Row } from "@jsudc/core";
import { ChevronDown, ChevronRight, CornerUpRight, MoreHorizontal, MoveRight } from "lucide-react";
import {
  type CSSProperties,
  memo,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { tableSection, useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { addDays, type CivilDay, dayKey, formatDay } from "../time/zoned.js";
import { useUiKit } from "../ui-kit/context.js";
import { boxClassName, boxStyle, hostDataOf, PLANNER_CELL_DATA } from "./boxProps.js";
import type {
  PlannerBarContext,
  PlannerCardContext,
  PlannerCardDay,
  PlannerCellProps,
  PlannerHostOptions,
} from "./host.js";
import {
  type MonthRun,
  type PackedBar,
  type PlannerDragKind,
  type PlannerItem,
  type PlannerLooseItem,
  type PlannerRow,
  packBars,
  type WeekRun,
} from "./model.js";
import {
  ScrollFrameCell,
  ScrollFrameHeadCell,
  ScrollFrameHeadLine,
  ScrollFrameRow,
} from "./ScrollFrame.js";
import { NO_PAN_SELECTOR } from "./scrollController.js";
import type { PlannerDropCell, PlannerRowDrop } from "./usePlannerPort.js";

/** The frame's column width and line height, as the frame's own variables. */
const COL = "var(--udc-frame-col-width, 3.5rem)";
const LINE = "var(--udc-frame-row-height, 2.5rem)";
/** A Week row's space above its first line of bars and under its last (O7), each its own (R13). */
const ROW_PAD_TOP = "var(--udc-planner-row-padding-top, var(--udc-planner-row-padding, 0px))";
const ROW_PAD_BOTTOM = "var(--udc-planner-row-padding-bottom, var(--udc-planner-row-padding, 0px))";
/** A Week row's least height, its line at the top included (O7); unset: its lines'. */
const ROW_MIN = "var(--udc-planner-row-min-height, 0px)";
/** The free space on either side of a bar within its days (O7). */
const BAR_INSET = "var(--udc-planner-bar-inset, 0.125rem)";

/** One day column as the head and the rows draw it. */
export interface PlannerDayInfo {
  day: CivilDay;
  key: string;
  weekend: boolean;
  /** The host's `nonWorkingDay`. */
  off: boolean;
  today: boolean;
  /** One of the Week's focus range (`focusRange`); always `false` in the Day preset. */
  focus?: boolean | undefined;
}

/** A day head's host content (`renderDayHead`), its context bound by the renderer. */
export type PlannerDayHeadFn = (day: PlannerDayInfo, column: number) => ReactNode;

/**
 * An empty day cell's host content (`renderEmptyCell` / `empty_cell_label`), bound by the
 * renderer; `null` while the window loads. Drawn only in a cell with no card (the drag's
 * preview counts as one).
 */
export type PlannerEmptyCellFn = (day: PlannerDayInfo, row: PlannerRow) => ReactNode;

/** A day of one row, as the host dresses it (`cellProps`, its context bound by the renderer). */
export type PlannerCellFn = (day: PlannerDayInfo, row: PlannerRow) => PlannerCellProps | undefined;

/** `cellProps` over the Week's days; the same object while nothing of it changes. */
export interface PlannerWeekCells {
  of: PlannerCellFn;
  days: readonly PlannerDayInfo[];
  /** The name of a day's cell ("Ana, Tuesday …"). */
  name: (row: PlannerRow, column: number) => string;
}

/** An empty cell's text: visual only (the cell's name says its row and day). */
function EmptyCell({ children }: { children: ReactNode }) {
  if (children === null || children === undefined || children === false) return null;
  return (
    <span aria-hidden className="udc-planner-empty-cell" data-testid="planner-empty-cell">
      {children}
    </span>
  );
}

// --- head -----------------------------------------------------------------------------------

/** The keyboard's marks on a focusable part: its line, its column, its bar. */
export const navAttrs = (line: string, column: number, bar?: string) => ({
  "data-nav-line": line,
  "data-nav-col": column,
  ...(bar !== undefined ? { "data-nav-bar": bar } : {}),
});

export function PlannerHead({
  months,
  weeks,
  days,
  onDayOpen,
  tabColumn,
  dayHead,
  weekHead,
}: {
  months: readonly MonthRun[];
  weeks: readonly WeekRun[];
  days: readonly PlannerDayInfo[];
  onDayOpen?: ((day: string) => void) | undefined;
  /** The day that is the grid's tab stop (the roving focus is on the head), else none. */
  tabColumn?: number | null | undefined;
  /** The host's content of a day head (`renderDayHead`, its context bound). */
  dayHead?: PlannerDayHeadFn | undefined;
  /** The host's content of a week head (`renderWeekHead`, its context bound). */
  weekHead?: ((week: WeekRun, label: string) => ReactNode) | undefined;
}) {
  const { t, intlLocale } = useI18n();
  return (
    <>
      <ScrollFrameHeadLine data-testid="planner-months" className="udc-planner-head-months">
        {months.map((m) => (
          <ScrollFrameHeadCell
            key={m.key}
            column={m.column}
            span={m.span}
            stickyLabel
            data-testid="planner-month"
            data-month={m.key}
          >
            {formatDay(m.first, intlLocale, { month: "long", year: "numeric" })}
          </ScrollFrameHeadCell>
        ))}
      </ScrollFrameHeadLine>
      <ScrollFrameHeadLine data-testid="planner-weeks" className="udc-planner-head-weeks">
        {weeks.map((w) => (
          <ScrollFrameHeadCell
            key={w.key}
            column={w.column}
            span={w.span}
            stickyLabel
            data-testid="planner-week"
            data-week={w.key}
            aria-label={t("APP", "PLANNER_WEEK_LABEL", { n: w.week })}
          >
            {weekHead
              ? weekHead(w, t("APP", "PLANNER_WEEK", { n: w.week }))
              : t("APP", "PLANNER_WEEK", { n: w.week })}
          </ScrollFrameHeadCell>
        ))}
      </ScrollFrameHeadLine>
      <ScrollFrameHeadLine data-testid="planner-days" className="udc-planner-head-days">
        {days.map((d, i) => {
          const full = formatDay(d.day, intlLocale, { dateStyle: "full" });
          const label = d.focus ? t("APP", "PLANNER_DAY_FOCUS", { day: full }) : full;
          const inner = dayHead ? (
            dayHead(d, i)
          ) : (
            <>
              <span className="udc-planner-weekday">
                {formatDay(d.day, intlLocale, { weekday: "short" })}
              </span>
              <span className="udc-planner-daynum">{d.day.d}</span>
            </>
          );
          const tab = tabColumn === i ? 0 : -1;
          return (
            <ScrollFrameHeadCell
              key={d.key}
              column={i}
              data-testid="planner-day"
              data-day={d.key}
              data-today={d.today || undefined}
              data-weekend={d.weekend || undefined}
              data-off={d.off || undefined}
              data-focus={d.focus || undefined}
              aria-label={label}
              aria-current={d.today ? "date" : undefined}
              className="udc-planner-day"
              {...(onDayOpen ? {} : { ...navAttrs("head", i), tabIndex: tab })}
            >
              {onDayOpen ? (
                <button
                  type="button"
                  className="udc-planner-day-button"
                  data-testid="planner-day-open"
                  aria-label={label}
                  tabIndex={tab}
                  {...navAttrs("head", i)}
                  onClick={() => onDayOpen(d.key)}
                >
                  {inner}
                </button>
              ) : (
                inner
              )}
            </ScrollFrameHeadCell>
          );
        })}
      </ScrollFrameHeadLine>
    </>
  );
}

/**
 * The shading under a row: weekends, the host's days off, and the line down today. One layer per
 * row, the same element for every row.
 */
export function PlannerBackdrop({
  days,
  columns,
}: {
  days: readonly PlannerDayInfo[];
  columns: number;
}) {
  // Consecutive shaded days as one block.
  const runs: { from: number; span: number }[] = [];
  days.forEach((d, i) => {
    if (!d.weekend && !d.off) return;
    const last = runs[runs.length - 1];
    if (last && last.from + last.span === i) last.span++;
    else runs.push({ from: i, span: 1 });
  });
  const today = days.findIndex((d) => d.today);
  // The focus range: a cell per day (over the shading, under the line down today).
  const focused: number[] = [];
  days.forEach((d, i) => {
    if (d.focus) focused.push(i);
  });
  return (
    <div
      aria-hidden
      className="udc-planner-backdrop"
      style={{
        position: "absolute",
        inset: 0,
        display: "grid",
        gridTemplateColumns: `repeat(${Math.max(columns, 0)}, ${COL})`,
        pointerEvents: "none",
      }}
    >
      {runs.map((r) => (
        <div
          key={r.from}
          className="udc-planner-shade"
          data-testid="planner-shade"
          style={{ gridColumn: `${r.from + 1} / span ${r.span}`, gridRow: 1 }}
        />
      ))}
      {focused.map((i) => (
        <div
          key={`focus:${i}`}
          className="udc-planner-focus-cell"
          data-testid="planner-focus-cell"
          data-day={days[i]?.key}
          data-focus=""
          data-focus-start={days[i - 1]?.focus ? undefined : ""}
          data-focus-end={days[i + 1]?.focus ? undefined : ""}
          style={{ gridColumn: `${i + 1} / span 1`, gridRow: 1 }}
        />
      ))}
      {today >= 0 ? (
        <div
          className="udc-planner-today-line"
          data-testid="planner-today-line"
          style={{ gridColumn: `${today + 1} / span 1`, gridRow: 1 }}
        />
      ) : null}
    </div>
  );
}

// --- rows -----------------------------------------------------------------------------------

/** How a bar looks: a palette tone, or a lookup's named colour drawn as its chip. */
export interface BarLook {
  tone: ColumnColor | null;
  color?: string | undefined;
  /** The `color_field`'s value as read (a lookup's label): part of the bar's name. */
  status?: string | undefined;
}

/** A bar drawn somewhere other than where its data says (dragged, or waiting on its write). */
export interface DrawnItem extends PlannerItem {
  preview?: boolean;
  pending?: boolean;
}

export interface PlannerRowViewProps {
  row: PlannerRow;
  items: readonly DrawnItem[];
  window: { first: CivilDay; days: number };
  labelDays: number;
  backdrop: ReactNode;
  /** The item being dragged (its copy in this row is drawn faded). */
  dragId: string | null;
  activeRowId: string | null | undefined;
  titleOf: (row: Row) => string;
  lookOf: (row: Row) => BarLook;
  ariaLabelOf: (item: PlannerItem, title: string, look: BarLook) => string;
  canDrag: (row: Row) => boolean;
  onBarPointerDown: (
    e: PointerEvent<HTMLElement>,
    item: PlannerItem,
    row: PlannerRow,
    kind: PlannerDragKind,
  ) => void;
  onBarClick: (item: PlannerItem) => void;
  renderBar?: PlannerHostOptions["renderBar"];
  /** The host's attributes on a bar's box (`barProps`). */
  barProps?: PlannerHostOptions["barProps"];
  renderRowHead?: PlannerHostOptions["renderRowHead"];
  /** The row is a drop target that refuses the dragged bar. */
  refused?: boolean;
  /** The drag is over the row's head (`rowHeadDrop`), which takes it or not. */
  headDrop?: PlannerHeadDrop | undefined;
  /** A payload over the row or dropped on it (R6): its head and its cells. */
  drop?: PlannerRowDrop | undefined;
  /** What the row's head carries to another planner (R6). */
  headSource?: PlannerHeadSource | undefined;
  /** The row's line for the keyboard (`row:<key>`). */
  navLine: string;
  /** The roving focus's tab stop when it is in this row: a column (`-1` the head) and a bar. */
  cursor?: { column: number; bar: string | null } | null | undefined;
  /** The name of the day cell the focus is on (`Ana, Tuesday 12 …`). */
  cellLabel?: ((column: number) => string) | undefined;
  /** Is this column a day of the focus range (`focusRange`)? */
  focusAt?: ((column: number) => boolean) | undefined;
  /** The host's attributes on the row's days (`cellProps`). */
  cells?: PlannerWeekCells | undefined;
  /** The item whose menu is open (its id), and the menu's wish to open or close. */
  menuId?: string | null | undefined;
  onMenuChange?: ((item: PlannerItem, row: PlannerRow, open: boolean) => void) | undefined;
  /** "Move to…" (the item's menu, `M`); none on a read-only planner. */
  onMoveTo?: ((item: PlannerItem, row: PlannerRow) => void) | undefined;
  /** The item has a payload for another planner (R6): it may be dragged out for it. */
  carries?: ((row: Row) => boolean) | undefined;
  /** The payload's way without a pointer (`onPayloadMenu`). */
  onPayload?: ((item: PlannerItem) => void) | undefined;
}

/** A row's head as a source of a payload; the same object while nothing of it changes. */
export interface PlannerHeadSource {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  /** It is being dragged. */
  dragging: boolean;
  /** `M` and Shift+F10 on it do something (`onPayloadMenu`). */
  menu: boolean;
}

/** A row's head: the host's (`renderRowHead`), else its label and its count. */
function rowHeadOf(
  row: PlannerRow,
  count: number,
  renderRowHead: PlannerHostOptions["renderRowHead"],
): ReactNode {
  return renderRowHead ? (
    // The renderer's wrapper gives the narrow layout's flag (and its own count).
    renderRowHead(row, { count, narrow: false })
  ) : (
    <span className="udc-planner-row-head">
      <span className="udc-planner-row-label" title={row.label}>
        {row.label}
      </span>
      <span className="udc-planner-row-count" data-testid="planner-row-count">
        {count}
      </span>
    </span>
  );
}

/** What a row's head says of the drag over it (its `data-drop`). */
export type PlannerHeadDrop = "allowed" | "refused";

/** The row head's part of the roving focus, and of the drag. */
const rowHeadProps = (
  tab: boolean,
  { navLine, row, headDrop, drop, headSource: source }: PlannerHeadParts,
) => ({
  ...navAttrs(navLine, -1),
  "data-drop": headDrop ?? drop?.head?.drop,
  "data-pending": drop?.head?.pending,
  tabIndex: tab ? 0 : -1,
  "aria-label": row.label,
  ...(source
    ? {
        "data-draggable": true,
        "data-drag-source": source.dragging ? "" : undefined,
        // A mouse's press on it is its drag, not a pan of the strip.
        "data-no-pan": "mouse",
        "aria-keyshortcuts": source.menu ? "M" : undefined,
        onPointerDown: (e: PointerEvent<HTMLElement>) => {
          // A control of the host's in the head is its own.
          const on = (e.target as Element).closest(NO_PAN_SELECTOR);
          if (on === e.currentTarget) source.onPointerDown(e);
        },
      }
    : {}),
});
type PlannerHeadParts = Pick<
  PlannerRowViewProps,
  "navLine" | "row" | "headDrop" | "drop" | "headSource"
>;

/** The cells of a Week row a payload is over or was dropped on: over the bars, the pointer passes. */
function DropCells({
  cells,
  columns,
}: {
  cells: readonly PlannerDropCell[] | undefined;
  columns: number;
}) {
  if (!cells?.length) return null;
  return (
    <div
      aria-hidden
      className="udc-planner-drop-cells"
      style={{ gridTemplateColumns: `repeat(${Math.max(columns, 0)}, ${COL})` }}
    >
      {cells.map((c) => (
        <div
          key={c.column}
          className="udc-planner-drop-cell"
          data-testid="planner-drop-cell"
          data-drop={c.drop}
          data-pending={c.pending}
          style={{ gridColumn: `${c.column + 1} / span 1`, gridRow: 1 }}
        />
      ))}
    </div>
  );
}

/** A day of the row the host answered for. */
interface HostCell {
  column: number;
  info: PlannerDayInfo;
  box: PlannerCellProps;
}

/**
 * The days of a Week row the host dressed (`cellProps`): a box each, between the shading and the
 * bars. The strip has no other element per day, so nothing is drawn for the rest. One with a
 * title takes the pointer for its tooltip (a press on it goes up to the frame, which pans) and is
 * a cell for assistive technology, except on the day the focus is on: the cursor's cell says it.
 */
function HostCells({
  cells,
  row,
  week,
  focused,
}: {
  cells: readonly HostCell[];
  row: PlannerRow;
  week: PlannerWeekCells;
  /** The column of the cursor's own cell, if it is in the row. */
  focused: number | null;
}) {
  return (
    <div
      className="udc-planner-cell-boxes"
      style={{ gridTemplateColumns: `repeat(${week.days.length}, ${COL})` }}
    >
      {cells.map(({ column, info, box }) => {
        const title = box.title || undefined;
        const read = title !== undefined && column !== focused;
        return (
          <div
            key={info.key}
            {...hostDataOf(box, PLANNER_CELL_DATA, "cellProps")}
            {...(read
              ? {
                  role: "gridcell",
                  "aria-colindex": column + 2,
                  "aria-label": week.name(row, column),
                }
              : { "aria-hidden": true })}
            data-testid="planner-cell-box"
            data-day={info.key}
            data-today={info.today || undefined}
            data-weekend={info.weekend || undefined}
            data-off={info.off || undefined}
            title={title}
            className={boxClassName("udc-planner-cell-box", box)}
            style={boxStyle(
              {
                gridColumn: `${column + 1} / span 1`,
                gridRow: 1,
                pointerEvents: title ? "auto" : "none",
              },
              box,
            )}
          />
        );
      })}
    </div>
  );
}

/** One row of the strip: its head, its bars packed on lines; its height follows the lines. */
export const PlannerRowView = memo(function PlannerRowView(props: PlannerRowViewProps) {
  const { row, items, window: win, labelDays, cells: week } = props;
  const packed = useMemo(() => packBars(items, win, labelDays), [items, win, labelDays]);
  const count = useMemo(() => items.filter((i) => !i.preview).length, [items]);
  const hostCells = useMemo(
    () =>
      week?.days.flatMap((info, column): HostCell[] => {
        const box = week.of(info, row);
        return box ? [{ column, info, box }] : [];
      }) ?? [],
    [week, row],
  );
  const head = rowHeadOf(row, count, props.renderRowHead);
  const cursor = props.cursor;
  /** The day cell the focus is on, when no bar is there. */
  const cell = cursor && cursor.bar === null && cursor.column >= 0 ? cursor.column : null;
  return (
    <ScrollFrameRow
      data-testid="planner-row"
      data-planner-row={row.key}
      data-row={row.key}
      data-lines={packed.lines}
      data-refused={props.refused || undefined}
      head={head}
      headProps={rowHeadProps(cursor?.column === -1, props)}
      bodyProps={{
        style: {
          // A row with no bar has no line in its grid: the least height is its whole height.
          minHeight: `max(calc(${packed.lines} * ${LINE} + ${ROW_PAD_TOP} + ${ROW_PAD_BOTTOM}), ${ROW_MIN})`,
          // The lines start under the row's top padding; a row under its least height is made
          // up by the space under its lines (not by taller lines), less the row's 1px line.
          paddingTop: ROW_PAD_TOP,
          paddingBottom: `max(${ROW_PAD_BOTTOM}, calc(${ROW_MIN} - 1px - ${ROW_PAD_TOP} - ${packed.lines} * ${LINE}))`,
        },
        className: "udc-planner-row-body",
      }}
    >
      {props.backdrop}
      {week && hostCells.length > 0 ? (
        <HostCells cells={hostCells} row={row} week={week} focused={cell} />
      ) : null}
      {cell !== null ? (
        // The day cell the focus is on, when no bar is there: one cell, not one per day.
        // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's cell, not a table's
        <div
          role="gridcell"
          aria-colindex={cell + 2}
          tabIndex={0}
          data-testid="planner-cell"
          data-day={dayKey(addDays(win.first, cell))}
          data-focus={props.focusAt?.(cell) || undefined}
          {...navAttrs(props.navLine, cell)}
          aria-label={props.cellLabel?.(cell)}
          title={hostCells.find((c) => c.column === cell)?.box.title || undefined}
          className="udc-planner-cell-cursor"
          style={{ gridColumn: `${cell + 1} / span 1`, gridRow: "1 / -1" }}
        />
      ) : null}
      {packed.bars.map((bar) => (
        <PlannerBarCell
          key={`${bar.item.id}${(bar.item as DrawnItem).preview ? ":preview" : ""}`}
          bar={bar as PackedBar<DrawnItem>}
          {...props}
        />
      ))}
      <DropCells cells={props.drop?.cells} columns={win.days} />
    </ScrollFrameRow>
  );
});

function PlannerBarCell({
  bar,
  row,
  window: win,
  labelDays,
  dragId,
  activeRowId,
  titleOf,
  lookOf,
  ariaLabelOf,
  canDrag,
  onBarPointerDown,
  onBarClick,
  renderBar,
  barProps,
  navLine,
  cursor,
  menuId,
  onMenuChange,
  onMoveTo,
  carries,
  onPayload,
}: PlannerRowViewProps & { bar: PackedBar<DrawnItem> }) {
  const { item } = bar;
  const title = titleOf(item.row);
  const look = lookOf(item.row);
  // The cell covers the bar and the days its title keeps free (clipped to the strip).
  const cellSpan = Math.min(bar.span + labelDays, win.days - bar.column);
  const movable = !item.preview && canDrag(item.row);
  const carrying = !item.preview && carries?.(item.row) === true;
  const draggable = movable || carrying;
  const toMove = movable ? onMoveTo : undefined;
  const toPlace = carrying ? onPayload : undefined;
  const dragging = item.preview === true || dragId === item.id;
  const ctx: PlannerBarContext = {
    plannerRow: row,
    first: dayKey(item.first),
    last: dayKey(item.last),
    title,
    dragging,
    pending: item.pending === true,
    clippedStart: bar.clippedStart,
    clippedEnd: bar.clippedEnd,
  };
  // The cell's padding is the inset on the bar's start; its width leaves as much at its end.
  const style: CSSProperties = { width: `calc(${bar.span} * ${COL} - 2 * ${BAR_INSET})` };
  const hostBox = barProps?.(item.row, ctx);
  const own = {
    "data-testid": item.preview ? "planner-bar-preview" : "planner-bar",
    "data-id": item.id,
    "data-row": row.key,
    "data-first": ctx.first,
    "data-last": ctx.last,
    "data-tone": look.tone ?? undefined,
    "data-color": look.color,
    "data-active": activeRowId === item.id || undefined,
    "data-drag-source": !item.preview && dragId === item.id ? "" : undefined,
    "data-pending": item.pending || undefined,
    "data-clipped-start": bar.clippedStart || undefined,
    "data-clipped-end": bar.clippedEnd || undefined,
    "data-draggable": draggable || undefined,
    ...(item.preview ? {} : navAttrs(navLine, bar.column, item.id)),
  };
  return (
    <ScrollFrameCell
      column={bar.column}
      span={cellSpan}
      line={bar.line}
      className="udc-planner-bar-cell"
      style={{ position: "relative", pointerEvents: "none" }}
    >
      <button
        type="button"
        {...hostDataOf(hostBox, own, "barProps")}
        {...own}
        aria-label={ariaLabelOf(item, title, look)}
        aria-keyshortcuts={toMove || toPlace ? "M" : undefined}
        tabIndex={!item.preview && cursor?.bar === item.id ? 0 : -1}
        className={boxClassName(
          cn("udc-planner-bar", look.color !== undefined && "udc-lookup-chip"),
          hostBox,
        )}
        style={boxStyle({ ...style, pointerEvents: item.preview ? "none" : "auto" }, hostBox)}
        onFocus={hostBox?.onFocus}
        onBlur={hostBox?.onBlur}
        onPointerDown={draggable ? (e) => onBarPointerDown(e, item, row, "move") : undefined}
        onClick={() => onBarClick(item)}
      >
        <span className="udc-planner-bar-content">
          {renderBar ? (
            renderBar(item.row, ctx)
          ) : (
            <span className="udc-planner-bar-title">{title}</span>
          )}
        </span>
        {movable && !bar.clippedStart ? (
          <span
            aria-hidden
            data-testid="planner-bar-start"
            className="udc-planner-bar-edge udc-planner-bar-edge-start"
            onPointerDown={(e) => {
              e.stopPropagation();
              onBarPointerDown(e, item, row, "resize-start");
            }}
          />
        ) : null}
        {movable && !bar.clippedEnd ? (
          <span
            aria-hidden
            data-testid="planner-bar-end"
            className="udc-planner-bar-edge udc-planner-bar-edge-end"
            onPointerDown={(e) => {
              e.stopPropagation();
              onBarPointerDown(e, item, row, "resize-end");
            }}
          />
        ) : null}
      </button>
      {(toMove || toPlace) && onMenuChange ? (
        <PlannerItemMenu
          name={title}
          open={menuId === item.id}
          onOpenChange={(open) => onMenuChange(item, row, open)}
          onMoveTo={toMove && (() => toMove(item, row))}
          onPayload={toPlace && (() => toPlace(item))}
          className="udc-planner-bar-menu"
          style={{ left: `calc(${bar.span} * ${COL} - ${BAR_INSET} - 1.375rem)` }}
        />
      ) : null}
    </ScrollFrameCell>
  );
}

// --- an item's menu (J8c) -------------------------------------------------------------------

/**
 * An item's menu: "Move to…", and "Place in another planner…" for an item with a payload whose
 * host hears `onPayloadMenu` (R6). Its trigger shows on hover, on focus and on touch (the lanes
 * board's reveal); from the keyboard `M` opens the dialog and Shift+F10 the menu.
 */
export function PlannerItemMenu({
  name,
  open,
  onOpenChange,
  onMoveTo,
  onPayload,
  className,
  style,
}: {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMoveTo: (() => void) | undefined;
  onPayload: (() => void) | undefined;
  className?: string;
  style?: CSSProperties;
}) {
  const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } = useUiKit();
  const { t } = useI18n();
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          tabIndex={-1}
          data-testid="planner-item-menu"
          aria-label={t("APP", "PLANNER_ITEM_MENU", { name })}
          className={cn("udc-planner-item-menu udc-lanes-reveal", className)}
          style={style}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <MoreHorizontal aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onMoveTo ? (
          <DropdownMenuItem data-testid="planner-move-to" onSelect={onMoveTo}>
            <MoveRight />
            {t("APP", "PLANNER_MOVE_TO")}
          </DropdownMenuItem>
        ) : null}
        {onPayload ? (
          <DropdownMenuItem data-testid="planner-payload-menu" onSelect={onPayload}>
            <CornerUpRight />
            {t("APP", "PLANNER_PAYLOAD_MENU")}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// --- the Day preset (J8c) -------------------------------------------------------------------

/** The Day preset's head: its one day. */
export function PlannerDayHead({
  day,
  tab,
  dayHead,
}: {
  day: PlannerDayInfo;
  tab: boolean;
  dayHead?: PlannerDayHeadFn | undefined;
}) {
  const { intlLocale } = useI18n();
  const label = formatDay(day.day, intlLocale, { dateStyle: "full" });
  return (
    <ScrollFrameHeadLine data-testid="planner-days" className="udc-planner-head-day">
      <ScrollFrameHeadCell
        column={0}
        stickyLabel={false}
        data-testid="planner-day"
        data-day={day.key}
        data-today={day.today || undefined}
        data-weekend={day.weekend || undefined}
        data-off={day.off || undefined}
        aria-current={day.today ? "date" : undefined}
        // The host's content is seen; the head's name stays the full date.
        aria-label={dayHead ? label : undefined}
        tabIndex={tab ? 0 : -1}
        {...navAttrs("head", 0)}
        className="udc-planner-day udc-planner-day-whole"
      >
        {dayHead ? dayHead(day, 0) : label}
      </ScrollFrameHeadCell>
    </ScrollFrameHeadLine>
  );
}

/** A card as it is drawn: dragged (`preview`: where it would land), waiting on its write. */
export interface DrawnCard extends PlannerLooseItem {
  preview?: boolean;
  pending?: boolean;
}

export interface PlannerCardProps {
  item: DrawnCard;
  placement: PlannerCardContext["placement"];
  plannerRow: PlannerRow | null;
  title: string;
  look: BarLook;
  ariaLabel: string;
  draggable: boolean;
  /** This item is being dragged (the card stays, faded). */
  dragSource: boolean;
  active: boolean;
  /** The roving focus's tab stop. */
  tab: boolean;
  /** The keyboard's marks (`navAttrs`), when the card is part of the grid's roving focus. */
  nav?: Record<string, unknown> | undefined;
  onPointerDown?: ((e: PointerEvent<HTMLElement>) => void) | undefined;
  onClick: () => void;
  renderCard?: PlannerHostOptions["renderCard"];
  renderBar?: PlannerHostOptions["renderBar"];
  /** The host's attributes on the card's box (`cardProps`). */
  cardProps?: PlannerHostOptions["cardProps"];
  /** The host's controls under the card's content, outside its button (`renderCardActions`). */
  renderCardActions?: PlannerHostOptions["renderCardActions"];
  menuOpen: boolean;
  onMenuChange?: ((open: boolean) => void) | undefined;
  onMoveTo?: (() => void) | undefined;
  /** The payload's way without a pointer (`onPayloadMenu`); none for a card with no payload. */
  onPayload?: (() => void) | undefined;
  /** The day column the card is in (`ctx.day`); `null` in the unplaced column. */
  day?: PlannerCardDay | null | undefined;
}

/**
 * A card: the Day preset's item in a row, the unplaced column's item. The bar's look (the tone
 * of `color_field`); the host's content through `renderCard`, else `renderBar`, else the title.
 */
export function PlannerCard(props: PlannerCardProps) {
  const { item, title, look } = props;
  const first = item.first ? dayKey(item.first) : null;
  const last = item.last ? dayKey(item.last) : null;
  const ctx: PlannerCardContext = {
    placement: props.placement,
    plannerRow: props.plannerRow,
    first,
    last,
    title,
    dragging: item.preview === true || props.dragSource,
    pending: item.pending === true,
    day: props.day ?? null,
  };
  const content = props.renderCard
    ? props.renderCard(item.row, ctx)
    : props.renderBar
      ? props.renderBar(item.row, {
          plannerRow: props.plannerRow ?? { key: "", value: null, raw: null, label: "" },
          first: first ?? "",
          last: last ?? "",
          title,
          dragging: ctx.dragging,
          pending: ctx.pending,
          clippedStart: false,
          clippedEnd: false,
        })
      : null;
  // The host's own controls: not on the drop preview; nothing returned, no container.
  const actions =
    props.renderCardActions && !item.preview ? props.renderCardActions(item.row, ctx) : null;
  const hasActions = actions !== null && actions !== undefined && actions !== false;
  // The host's attributes go on the card's box: the button, or the frame that holds it.
  const hostBox = props.cardProps?.(item.row, ctx);
  const own = {
    "data-testid": item.preview ? "planner-card-preview" : "planner-card",
    "data-id": item.id,
    "data-row": props.plannerRow?.key,
    "data-first": first ?? undefined,
    "data-last": last ?? undefined,
    "data-undated": first === null || undefined,
    "data-tone": look.tone ?? undefined,
    "data-color": look.color,
    "data-active": props.active || undefined,
    "data-drag-source": props.dragSource || undefined,
    "data-pending": item.pending || undefined,
    "data-draggable": props.draggable || undefined,
    ...props.nav,
  };
  const buttonBox = hasActions ? undefined : hostBox;
  const button = (
    <button
      type="button"
      {...hostDataOf(buttonBox, own, "cardProps")}
      {...own}
      aria-label={props.ariaLabel}
      aria-keyshortcuts={props.onMoveTo || props.onPayload ? "M" : undefined}
      tabIndex={item.preview ? -1 : props.tab ? 0 : -1}
      className={boxClassName(
        cn("udc-planner-bar udc-planner-card", look.color !== undefined && "udc-lookup-chip"),
        buttonBox,
      )}
      style={boxStyle({ pointerEvents: item.preview ? "none" : "auto" }, buttonBox)}
      onFocus={buttonBox?.onFocus}
      onBlur={buttonBox?.onBlur}
      onPointerDown={props.draggable ? props.onPointerDown : undefined}
      onClick={props.onClick}
      onKeyDown={(e) => {
        const act = props.onMoveTo ?? props.onPayload;
        if (!act || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key === "m" || e.key === "M") {
          e.preventDefault();
          act();
        } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          // The menu where there is something to choose from; a payload alone, at once.
          if (props.onMoveTo) props.onMenuChange?.(true);
          else act();
        }
      }}
    >
      <span className="udc-planner-bar-content">
        {content ?? <span className="udc-planner-card-title">{title}</span>}
      </span>
    </button>
  );
  const frameOwn = {
    "data-testid": "planner-card-frame",
    "data-tone": look.tone ?? undefined,
    "data-color": look.color,
    "data-active": props.active || undefined,
    "data-drag-source": props.dragSource || undefined,
    "data-pending": item.pending || undefined,
    "data-undated": first === null || undefined,
  };
  return (
    <div
      className="udc-planner-card-wrap udc-lanes-reveal-host"
      data-card-actions={hasActions || undefined}
    >
      {hasActions ? (
        // The frame is the card's box (its tone, border, background), the button and the host's
        // controls side by side in it: a `<button>` may not hold another. The host's focus
        // handlers hear its button and its controls (focus bubbles in React).
        // biome-ignore lint/a11y/noStaticElementInteractions: a focus listener over focusable children
        <div
          {...hostDataOf(hostBox, frameOwn, "cardProps")}
          {...frameOwn}
          className={boxClassName(
            cn(
              "udc-planner-bar udc-planner-card-frame",
              look.color !== undefined && "udc-lookup-chip",
            ),
            hostBox,
          )}
          style={hostBox?.style}
          onFocus={hostBox?.onFocus}
          onBlur={hostBox?.onBlur}
        >
          {button}
          <PlannerCardActions id={item.id} label={title} tab={props.tab}>
            {actions}
          </PlannerCardActions>
        </div>
      ) : (
        button
      )}
      {(props.onMoveTo || props.onPayload) && props.onMenuChange && !item.preview ? (
        <PlannerItemMenu
          name={title}
          open={props.menuOpen}
          onOpenChange={props.onMenuChange}
          onMoveTo={props.onMoveTo}
          onPayload={props.onPayload}
          className="udc-planner-card-menu"
        />
      ) : null}
    </div>
  );
}

/** What can take the focus inside a host's card actions. */
const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';
/** The `tabindex` a host's control had before the roving focus took it out of the tab order. */
const HOST_TABINDEX = "data-udc-host-tabindex";

/**
 * In the tab order (`tab`) or not: every focusable element inside `el` gets `tabindex="-1"`,
 * its own value kept aside to be given back. A host's later change of it is kept too.
 */
export function syncCardActionsTabOrder(el: HTMLElement, tab: boolean): void {
  for (const node of el.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    const current = node.getAttribute("tabindex");
    const kept = node.getAttribute(HOST_TABINDEX);
    if (tab) {
      if (kept === null) continue;
      node.removeAttribute(HOST_TABINDEX);
      if (kept === "") node.removeAttribute("tabindex");
      else node.setAttribute("tabindex", kept);
    } else if (current !== "-1") {
      node.setAttribute(HOST_TABINDEX, current ?? "");
      node.setAttribute("tabindex", "-1");
    } else if (kept === null) {
      node.setAttribute(HOST_TABINDEX, "-1");
    }
  }
}

/**
 * A card's host controls: a `group` named by the card's title, outside the card's button. Only
 * the card that is the roving focus's tab stop has them in the tab order (Tab from the card
 * reaches them, then leaves the grid); the others' are taken out, as the host's tree changes too.
 */
function PlannerCardActions({
  id,
  label,
  tab,
  children,
}: {
  id: string;
  label: string;
  tab: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    syncCardActionsTabOrder(el, tab);
    if (typeof MutationObserver === "undefined") return;
    const watch = new MutationObserver(() => syncCardActionsTabOrder(el, tab));
    watch.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["tabindex"],
    });
    return () => watch.disconnect();
  }, [tab]);
  return (
    // A group inside the grid's cell, named by its card: no <fieldset> (a form's, styled as one).
    // biome-ignore lint/a11y/useSemanticElements: see above
    <div
      ref={ref}
      role="group"
      aria-label={label}
      data-testid="planner-card-actions"
      data-id={id}
      className="udc-planner-card-actions"
    >
      {children}
    </div>
  );
}

export interface PlannerDayRowViewProps {
  row: PlannerRow;
  /** The preset's day: its cell is marked as its head (weekend, off, today). */
  day?: PlannerDayInfo | undefined;
  /** The row's cards in the order drawn (`dayCards`), the dragged one's preview last. */
  cards: readonly DrawnCard[];
  navLine: string;
  cursor?: { column: number; bar: string | null } | null | undefined;
  /** The name of the row's day cell. */
  cellLabel: string;
  renderRowHead?: PlannerHostOptions["renderRowHead"];
  refused?: boolean;
  headDrop?: PlannerHeadDrop | undefined;
  drop?: PlannerRowDrop | undefined;
  headSource?: PlannerHeadSource | undefined;
  /** Draws one card (the renderer's, with its drag, menu and look). */
  card: (item: DrawnCard, index: number, tab: boolean) => ReactNode;
  /** An empty cell's content (`renderEmptyCell` / `empty_cell_label`). */
  empty?: PlannerEmptyCellFn | undefined;
  /** The host's attributes on the day's cell (`cellProps`). */
  cell?: PlannerCellFn | undefined;
}

/** The host's part of a day cell of the Day (`cellProps`): spread before the planner's own. */
const hostCellProps = (box: PlannerCellProps | undefined, column: number, className: string) => ({
  ...hostDataOf(box, PLANNER_CELL_DATA, "cellProps"),
  title: box?.title || undefined,
  className: boxClassName(className, box),
  style: boxStyle({ gridColumn: `${column + 1} / span 1`, gridRow: "1", minWidth: 0 }, box),
});

/** A day cell of the Day a payload is over or was dropped on (R6). */
const dropCellProps = (drop: PlannerRowDrop | undefined, column: number) => {
  const cell = drop?.cells.find((c) => c.column === column);
  return { "data-drop": cell?.drop, "data-pending": cell?.pending };
};

/** A row of the Day preset: its head, its cards side by side, wrapping (the row grows). */
export const PlannerDayRowView = memo(function PlannerDayRowView(props: PlannerDayRowViewProps) {
  const { row, cards, cursor, navLine } = props;
  const count = cards.filter((c) => !c.preview).length;
  return (
    <ScrollFrameRow
      data-testid="planner-row"
      data-planner-row={row.key}
      data-row={row.key}
      data-refused={props.refused || undefined}
      head={rowHeadOf(row, count, props.renderRowHead)}
      headProps={rowHeadProps(cursor?.column === -1, props)}
      bodyProps={{ className: "udc-planner-row-body udc-planner-day-body" }}
    >
      <ScrollFrameCell
        {...hostCellProps(props.day && props.cell?.(props.day, row), 0, "udc-planner-day-cards")}
        column={0}
        data-testid="planner-day-cell"
        data-day={props.day?.key}
        data-today={props.day?.today || undefined}
        data-weekend={props.day?.weekend || undefined}
        data-off={props.day?.off || undefined}
        {...dropCellProps(props.drop, 0)}
        aria-label={props.cellLabel}
        tabIndex={cursor && cursor.column >= 0 && cursor.bar === null ? 0 : -1}
        {...navAttrs(navLine, 0)}
      >
        {cards.map((c, i) => props.card(c, i, cursor?.bar === c.id))}
        {cards.length === 0 && props.empty && props.day ? (
          <EmptyCell>{props.empty(props.day, row)}</EmptyCell>
        ) : null}
      </ScrollFrameCell>
    </ScrollFrameRow>
  );
});

// --- the Day preset over a range of days ----------------------------------------------------

/**
 * The head of a Day range: one cell per day (its weekday and date; today marked; weekends and
 * the host's days off shaded, as in the Week). Its days are the head line of the keyboard.
 */
export function PlannerDayRangeHead({
  days,
  tabColumn,
  dayHead,
}: {
  days: readonly PlannerDayInfo[];
  /** The day that is the grid's tab stop (the roving focus is on the head), else none. */
  tabColumn?: number | null | undefined;
  dayHead?: PlannerDayHeadFn | undefined;
}) {
  const { intlLocale } = useI18n();
  return (
    <ScrollFrameHeadLine data-testid="planner-days" className="udc-planner-head-range">
      {days.map((d, i) => (
        <ScrollFrameHeadCell
          key={d.key}
          column={i}
          stickyLabel={false}
          data-testid="planner-day"
          data-day={d.key}
          data-today={d.today || undefined}
          data-weekend={d.weekend || undefined}
          data-off={d.off || undefined}
          aria-label={formatDay(d.day, intlLocale, { dateStyle: "full" })}
          aria-current={d.today ? "date" : undefined}
          tabIndex={tabColumn === i ? 0 : -1}
          {...navAttrs("head", i)}
          className="udc-planner-day udc-planner-day-range"
        >
          {dayHead ? (
            dayHead(d, i)
          ) : (
            <>
              <span className="udc-planner-weekday">
                {formatDay(d.day, intlLocale, { weekday: "short" })}
              </span>
              <span className="udc-planner-daynum">
                {formatDay(d.day, intlLocale, { day: "numeric", month: "short" })}
              </span>
            </>
          )}
        </ScrollFrameHeadCell>
      ))}
    </ScrollFrameHeadLine>
  );
}

/** One day column of a row of a Day range: its day, and its cards in `dayCards`' order. */
export interface PlannerDayColumn {
  info: PlannerDayInfo;
  cards: readonly DrawnCard[];
}

export interface PlannerDayRangeRowViewProps {
  row: PlannerRow;
  /** The row's day columns, left to right. */
  columns: readonly PlannerDayColumn[];
  /** The items drawn in the row (each once, however many days it covers). */
  count: number;
  navLine: string;
  cursor?: { column: number; bar: string | null } | null | undefined;
  /** The name of a day cell of the row. */
  cellLabel: (column: number) => string;
  renderRowHead?: PlannerHostOptions["renderRowHead"];
  refused?: boolean;
  headDrop?: PlannerHeadDrop | undefined;
  drop?: PlannerRowDrop | undefined;
  headSource?: PlannerHeadSource | undefined;
  /** Draws one card of a column (the renderer's, with its drag, menu and look). */
  card: (item: DrawnCard, column: number, index: number, tab: boolean) => ReactNode;
  /** An empty cell's content (`renderEmptyCell` / `empty_cell_label`). */
  empty?: PlannerEmptyCellFn | undefined;
  /** The host's attributes on a day's cell (`cellProps`). */
  cell?: PlannerCellFn | undefined;
}

/**
 * A row of a Day range: its head, then a cell per day with that day's cards stacked (an item
 * over several days is a card in each of its columns); the row grows with its fullest day.
 */
export function PlannerDayRangeRowView(props: PlannerDayRangeRowViewProps) {
  const { row, columns, cursor, navLine } = props;
  return (
    <ScrollFrameRow
      data-testid="planner-row"
      data-planner-row={row.key}
      data-row={row.key}
      data-refused={props.refused || undefined}
      head={rowHeadOf(row, props.count, props.renderRowHead)}
      headProps={rowHeadProps(cursor?.column === -1, props)}
      bodyProps={{ className: "udc-planner-row-body udc-planner-day-body" }}
    >
      {columns.map((col, i) => (
        <ScrollFrameCell
          key={col.info.key}
          {...hostCellProps(
            props.cell?.(col.info, row),
            i,
            "udc-planner-day-cards udc-planner-day-column",
          )}
          column={i}
          data-testid="planner-day-cell"
          data-planner-day={col.info.key}
          data-day={col.info.key}
          data-today={col.info.today || undefined}
          data-weekend={col.info.weekend || undefined}
          data-off={col.info.off || undefined}
          {...dropCellProps(props.drop, i)}
          aria-label={props.cellLabel(i)}
          tabIndex={cursor && cursor.column === i && cursor.bar === null ? 0 : -1}
          {...navAttrs(navLine, i)}
        >
          {col.cards.map((c, j) =>
            props.card(c, i, j, cursor?.bar === c.id && cursor.column === i),
          )}
          {col.cards.length === 0 && props.empty ? (
            <EmptyCell>{props.empty(col.info, row)}</EmptyCell>
          ) : null}
        </ScrollFrameCell>
      ))}
    </ScrollFrameRow>
  );
}

// --- groups ---------------------------------------------------------------------------------

export function PlannerGroupHead({
  label,
  rows,
  folded,
  onToggle,
  groupKey,
  tab = false,
  collection,
  content,
}: {
  label: string;
  rows: number;
  folded: boolean;
  onToggle: () => void;
  groupKey: string;
  /**
   * The host's content (`renderGroupHead`, its context bound; it gets the count's text): beside
   * the fold button, which then holds the chevron alone.
   */
  content?: ((rowsLabel: string) => ReactNode) | undefined;
  /** The roving focus's tab stop is on this head. */
  tab?: boolean;
  /**
   * The planner's collection: the count's noun ("2 people") is its
   * `TBL_<COLLECTION>.PLANNER_ROWS` first, else the app's / library's `PLANNER_ROWS`.
   */
  collection?: string | undefined;
}) {
  const { t, tMaybe } = useI18n();
  const rowsLabel =
    (collection ? tMaybe(tableSection(collection), "PLANNER_ROWS", { n: rows }) : null) ??
    t("APP", "PLANNER_ROWS", { n: rows });
  const Chevron = folded ? ChevronRight : ChevronDown;
  const toggle = (
    <button
      type="button"
      data-testid="planner-group-toggle"
      data-group={groupKey}
      tabIndex={tab ? 0 : -1}
      {...navAttrs(`group:${groupKey}`, 0)}
      aria-expanded={!folded}
      aria-label={t("APP", folded ? "PLANNER_UNFOLD" : "PLANNER_FOLD", { name: label })}
      className={cn("udc-planner-group-head", content && "udc-planner-group-toggle")}
      onClick={onToggle}
    >
      <Chevron aria-hidden className="udc-planner-group-chevron" />
      {content ? null : (
        <>
          <span className="udc-planner-group-label">{label}</span>
          <span className="udc-planner-group-count" data-testid="planner-group-count">
            {rowsLabel}
          </span>
        </>
      )}
    </button>
  );
  if (!content) return toggle;
  // The library's fold button, then the host's content (not inside the button: it may hold
  // controls of its own). The panel's head row lays both out (a flex row).
  return (
    <>
      {toggle}
      <div
        className="udc-planner-group-head-content"
        data-testid="planner-group-head-host"
        data-group={groupKey}
      >
        {content(rowsLabel)}
      </div>
    </>
  );
}
