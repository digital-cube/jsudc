// The planner's drawing (J8b): the head's three lines, a row of the strip with its packed bars,
// a bar, a group's head. The data, the writes and the drag are `PlannerRenderer`'s.
import type { ColumnColor, Row } from "@jsudc/core";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type CSSProperties, memo, type PointerEvent, type ReactNode, useMemo } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { type CivilDay, dayKey, formatDay } from "../time/zoned.js";
import type { PlannerBarContext, PlannerHostOptions } from "./host.js";
import {
  type MonthRun,
  type PackedBar,
  type PlannerDragKind,
  type PlannerItem,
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

/** The frame's column width and line height, as the frame's own variables. */
const COL = "var(--udc-frame-col-width, 3.5rem)";
const LINE = "var(--udc-frame-row-height, 2.5rem)";

/** One day column as the head and the rows draw it. */
export interface PlannerDayInfo {
  day: CivilDay;
  key: string;
  weekend: boolean;
  /** The host's `nonWorkingDay`. */
  off: boolean;
  today: boolean;
}

// --- head -----------------------------------------------------------------------------------

export function PlannerHead({
  months,
  weeks,
  days,
  onDayOpen,
}: {
  months: readonly MonthRun[];
  weeks: readonly WeekRun[];
  days: readonly PlannerDayInfo[];
  onDayOpen?: ((day: string) => void) | undefined;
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
            {t("APP", "PLANNER_WEEK", { n: w.week })}
          </ScrollFrameHeadCell>
        ))}
      </ScrollFrameHeadLine>
      <ScrollFrameHeadLine data-testid="planner-days" className="udc-planner-head-days">
        {days.map((d, i) => {
          const label = formatDay(d.day, intlLocale, { dateStyle: "full" });
          const inner = (
            <>
              <span className="udc-planner-weekday">
                {formatDay(d.day, intlLocale, { weekday: "short" })}
              </span>
              <span className="udc-planner-daynum">{d.day.d}</span>
            </>
          );
          return (
            <ScrollFrameHeadCell
              key={d.key}
              column={i}
              data-testid="planner-day"
              data-day={d.key}
              data-today={d.today || undefined}
              data-weekend={d.weekend || undefined}
              data-off={d.off || undefined}
              aria-label={label}
              aria-current={d.today ? "date" : undefined}
              className="udc-planner-day"
            >
              {onDayOpen ? (
                <button
                  type="button"
                  className="udc-planner-day-button"
                  data-testid="planner-day-open"
                  aria-label={label}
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
  renderRowHead?: PlannerHostOptions["renderRowHead"];
  /** The row is a drop target that refuses the dragged bar. */
  refused?: boolean;
}

/** One row of the strip: its head, its bars packed on lines; its height follows the lines. */
export const PlannerRowView = memo(function PlannerRowView(props: PlannerRowViewProps) {
  const { row, items, window: win, labelDays } = props;
  const packed = useMemo(() => packBars(items, win, labelDays), [items, win, labelDays]);
  const count = useMemo(() => items.filter((i) => !i.preview).length, [items]);
  const head = props.renderRowHead ? (
    props.renderRowHead(row, { count })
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
  return (
    <ScrollFrameRow
      data-testid="planner-row"
      data-planner-row={row.key}
      data-row={row.key}
      data-lines={packed.lines}
      data-refused={props.refused || undefined}
      head={head}
      bodyProps={{
        style: { minHeight: `calc(${packed.lines} * ${LINE})` },
        className: "udc-planner-row-body",
      }}
    >
      {props.backdrop}
      {packed.bars.map((bar) => (
        <PlannerBarCell
          key={`${bar.item.id}${(bar.item as DrawnItem).preview ? ":preview" : ""}`}
          bar={bar as PackedBar<DrawnItem>}
          {...props}
        />
      ))}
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
}: PlannerRowViewProps & { bar: PackedBar<DrawnItem> }) {
  const { item } = bar;
  const title = titleOf(item.row);
  const look = lookOf(item.row);
  // The cell covers the bar and the days its title keeps free (clipped to the strip).
  const cellSpan = Math.min(bar.span + labelDays, win.days - bar.column);
  const draggable = !item.preview && canDrag(item.row);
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
  const style: CSSProperties = { width: `calc(${bar.span} * ${COL} - 0.25rem)` };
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
        data-testid={item.preview ? "planner-bar-preview" : "planner-bar"}
        data-id={item.id}
        data-row={row.key}
        data-first={ctx.first}
        data-last={ctx.last}
        data-tone={look.tone ?? undefined}
        data-color={look.color}
        data-active={activeRowId === item.id || undefined}
        data-drag-source={!item.preview && dragId === item.id ? "" : undefined}
        data-pending={item.pending || undefined}
        data-clipped-start={bar.clippedStart || undefined}
        data-clipped-end={bar.clippedEnd || undefined}
        data-draggable={draggable || undefined}
        aria-label={ariaLabelOf(item, title, look)}
        tabIndex={item.preview ? -1 : 0}
        className={cn("udc-planner-bar", look.color !== undefined && "udc-lookup-chip")}
        style={{ ...style, pointerEvents: item.preview ? "none" : "auto" }}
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
        {draggable && !bar.clippedStart ? (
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
        {draggable && !bar.clippedEnd ? (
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
    </ScrollFrameCell>
  );
}

// --- groups ---------------------------------------------------------------------------------

export function PlannerGroupHead({
  label,
  rows,
  folded,
  onToggle,
  groupKey,
}: {
  label: string;
  rows: number;
  folded: boolean;
  onToggle: () => void;
  groupKey: string;
}) {
  const { t } = useI18n();
  const Chevron = folded ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      data-testid="planner-group-toggle"
      data-group={groupKey}
      aria-expanded={!folded}
      aria-label={t("APP", folded ? "PLANNER_UNFOLD" : "PLANNER_FOLD", { name: label })}
      className="udc-planner-group-head"
      onClick={onToggle}
    >
      <Chevron aria-hidden className="udc-planner-group-chevron" />
      <span className="udc-planner-group-label">{label}</span>
      <span className="udc-planner-group-count" data-testid="planner-group-count">
        {t("APP", "PLANNER_ROWS", { n: rows })}
      </span>
    </button>
  );
}
