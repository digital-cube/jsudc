import type { CalendarEventStyle } from "@jsudc/core";
import { Repeat } from "lucide-react";
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { cn } from "../lib/utils.js";
import { ACCENT, type CalendarEvent, type DragKind } from "./model.js";

/**
 * The fill and edges an event colour draws with, legible in both themes: a tint over the
 * surface, a solid left edge. `tentative` is lighter with a dashed outline, `cancelled` fainter,
 * `busy` hatched. The text stays `foreground` on every one of them.
 */
export function eventTint(
  color: string | null,
  strength = 16,
  look: CalendarEventStyle = "solid",
): CSSProperties {
  const c = color ?? ACCENT;
  const mix = (pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--surface))`;
  switch (look) {
    case "tentative":
      return {
        background: mix(Math.round(strength / 2)),
        borderColor: c,
        borderStyle: "dashed",
        borderTopWidth: 1,
        borderRightWidth: 1,
        borderBottomWidth: 1,
      };
    case "cancelled":
      return { background: mix(Math.round(strength / 2)), borderLeftColor: c };
    case "busy":
      return {
        background: `repeating-linear-gradient(135deg, ${mix(strength + 6)} 0 4px, ${mix(Math.round(strength / 3))} 4px 8px)`,
        borderLeftColor: c,
      };
    default:
      return { background: mix(strength), borderLeftColor: c };
  }
}

/**
 * The repeat mark of an occurrence of a series (`series_field`): a small icon before the title,
 * named for a screen reader. Nothing for a row that is not one.
 */
export function SeriesMark({ ev, label }: { ev: Pick<CalendarEvent, "series">; label: string }) {
  if (!ev.series) return null;
  return (
    <Repeat
      role="img"
      aria-label={label}
      data-testid="cal-series"
      className="udc:inline udc:size-3 udc:shrink-0 udc:self-center udc:text-muted-foreground"
    />
  );
}

/** The title's text style of a look: struck through when cancelled. */
export function titleLook(look: CalendarEventStyle): CSSProperties | undefined {
  return look === "cancelled" ? { textDecorationLine: "line-through" } : undefined;
}

/**
 * One timed event's segment in a day column: title and time; edges to resize;
 * the body to move. An event across midnight draws a segment in each day:
 * `segment.before` (it began earlier: no top edge to resize, the top corners
 * square) and `segment.after` (it goes on: no bottom edge, the bottom square).
 */
export function EventBlock({
  ev,
  style,
  timeLabel,
  startIso,
  readOnly,
  dragging,
  segment = { before: false, after: false },
  onPointerDown,
  onOpen,
  seriesLabel = "Repeats",
}: {
  ev: CalendarEvent;
  style: CSSProperties;
  timeLabel: string;
  startIso: string;
  readOnly: boolean;
  dragging: boolean;
  segment?: { before: boolean; after: boolean };
  onPointerDown: (e: ReactPointerEvent<HTMLElement>, kind: DragKind) => void;
  /** A click (or Enter / Space): the grid drops the click that ends a drag. */
  onOpen: (el: HTMLElement) => void;
  /** The repeat mark's name (`APP.CAL_SERIES`). */
  seriesLabel?: string;
}) {
  const short = typeof style.height === "number" && style.height < 36;
  // A busy block is not a control: no detail to open, nothing to drag.
  const busy = ev.look === "busy";
  const Tag = busy ? "div" : "button";
  return (
    <Tag
      {...(busy
        ? {}
        : {
            type: "button" as const,
            "aria-label": ev.series
              ? `${ev.title}, ${timeLabel}, ${seriesLabel}`
              : `${ev.title}, ${timeLabel}`,
            onPointerDown: (e: ReactPointerEvent<HTMLElement>) => onPointerDown(e, "move"),
            onClick: (e: ReactMouseEvent<HTMLElement>) => onOpen(e.currentTarget),
          })}
      data-testid="cal-event"
      data-event-id={ev.id}
      data-start={startIso}
      data-color={ev.color ?? ""}
      data-look={ev.look}
      data-series={ev.series || undefined}
      data-continues-before={segment.before || undefined}
      data-continues-after={segment.after || undefined}
      className={cn(
        "udc-calendar-event",
        "udc:group/ev udc:absolute udc:z-10 udc:block udc:overflow-hidden udc:rounded-md udc:border-l-[3px] udc:px-1.5 udc:py-0.5 udc:text-left udc:text-foreground udc:select-none",
        "udc:shadow-[0_0_0_1px_var(--surface)] udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:outline-none",
        busy ? "udc:cursor-default" : readOnly ? "udc:cursor-pointer" : "udc:cursor-grab",
        segment.before && "udc:rounded-t-none",
        segment.after && "udc:rounded-b-none",
        dragging &&
          "udc:z-30 udc:cursor-grabbing udc:opacity-90 udc:shadow-lg udc:ring-2 udc:ring-primary/40",
      )}
      style={{ ...eventTint(ev.color, 16, ev.look), ...style }}
    >
      {!readOnly && !busy && !segment.before ? (
        <div
          data-testid="cal-resize-start"
          className="udc:absolute udc:inset-x-0 udc:top-0 udc:h-1.5 udc:cursor-ns-resize"
          onPointerDown={(e) => onPointerDown(e, "resize-start")}
        />
      ) : null}
      <div
        className={cn(
          "udc:flex udc:min-w-0 udc:gap-1.5",
          short ? "udc:items-baseline" : "udc:flex-col udc:gap-0",
        )}
      >
        <span className="udc:flex udc:min-w-0 udc:items-center udc:gap-1">
          <SeriesMark ev={ev} label={seriesLabel} />
          <span
            className="udc:truncate udc:text-[11.5px] udc:leading-tight udc:font-semibold"
            data-testid="cal-event-title"
            style={titleLook(ev.look)}
          >
            {ev.title}
          </span>
        </span>
        <span
          className="udc:truncate udc:text-[10.5px] udc:leading-tight udc:text-muted-foreground udc:tabular-nums"
          data-testid="cal-event-time"
        >
          {timeLabel}
        </span>
      </div>
      {!readOnly && !busy && !segment.after ? (
        <div
          data-testid="cal-resize-end"
          className="udc:absolute udc:inset-x-0 udc:bottom-0 udc:h-1.5 udc:cursor-ns-resize udc:after:absolute udc:after:bottom-0.5 udc:after:left-1/2 udc:after:h-0.5 udc:after:w-4 udc:after:-translate-x-1/2 udc:after:rounded-full udc:after:bg-foreground/25 udc:after:opacity-0 udc:group-hover/ev:after:opacity-100"
          onPointerDown={(e) => onPointerDown(e, "resize-end")}
        />
      ) : null}
    </Tag>
  );
}
