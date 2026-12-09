import type { CalendarOptions } from "@jsudc/core";
import { useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import {
  type CivilDay,
  dayKey,
  formatDay,
  formatTime,
  parseDayKey,
  sameDay,
} from "../time/zoned.js";
import { useUiKit } from "../ui-kit/context.js";
import { eventTint, SeriesMark, titleLook } from "./EventBlock.js";
import { type CalendarEvent, type CalendarWindow, monthCellEvents } from "./model.js";

const DRAG_TYPE = "application/x-udc-event";
/** The cell a chip was dragged from: an all-day event over several days moves by the difference. */
const FROM_TYPE = "application/x-udc-from-day";

/**
 * A cell per day of the weeks the month touches: up to
 * `month_max_chips_per_day` chips, then "+N more" for the rest. A chip drags
 * to another day (keeping its time and length); the day number opens that day.
 * An all-day event with dates (`all_day_field`) is at the top of every cell it
 * covers, without a time; dragged from one of them, it moves by as many days.
 */
export function MonthGrid({
  win,
  events,
  opts,
  timeZone,
  today,
  readOnly,
  onMoveToDay,
  onOpen,
  onDay,
}: {
  win: CalendarWindow;
  events: CalendarEvent[];
  opts: CalendarOptions;
  timeZone: string;
  today: CivilDay;
  readOnly: boolean;
  /** `from`: the cell the chip was dragged from. */
  onMoveToDay: (ev: CalendarEvent, day: CivilDay, from: CivilDay) => void;
  onOpen: (ev: CalendarEvent, el: HTMLElement) => void;
  onDay: (day: CivilDay) => void;
}) {
  const { Popover, PopoverContent, PopoverTrigger } = useUiKit();
  const { t, intlLocale } = useI18n();
  const [over, setOver] = useState<string | null>(null);
  const weekdays = win.days.slice(0, 7);
  const byId = new Map(events.map((e) => [e.id, e]));
  const max = opts.month_max_chips_per_day;

  const chip = (ev: CalendarEvent, day: CivilDay, inPopover = false) => {
    const busy = ev.look === "busy";
    const movable = !readOnly && ev.editable;
    const className = cn(
      "udc-calendar-event",
      "udc:flex udc:w-full udc:min-w-0 udc:items-center udc:gap-1 udc:rounded-sm udc:border-l-[3px] udc:px-1 udc:py-px udc:text-left udc:text-[11px] udc:leading-4 udc:text-foreground",
      movable && "udc:cursor-grab",
      inPopover && "udc:py-0.5",
    );
    const body = (
      <>
        {ev.days ? null : (
          <span className="udc:shrink-0 udc:text-muted-foreground udc:tabular-nums">
            {formatTime(ev.start, intlLocale, timeZone)}
          </span>
        )}
        <SeriesMark ev={ev} label={t("APP", "CAL_SERIES")} />
        <span
          className="udc:truncate udc:font-medium"
          data-testid="cal-chip-title"
          style={titleLook(ev.look)}
        >
          {ev.title}
        </span>
      </>
    );
    // A busy chip opens nothing and does not move.
    return busy ? (
      <div
        key={ev.id}
        data-testid="cal-chip"
        data-event-id={ev.id}
        data-color={ev.color ?? ""}
        data-look={ev.look}
        data-series={ev.series || undefined}
        data-all-day={ev.days ? true : undefined}
        className={className}
        style={eventTint(ev.color, 14, ev.look)}
      >
        {body}
      </div>
    ) : (
      <button
        key={ev.id}
        type="button"
        draggable={movable}
        data-testid="cal-chip"
        data-event-id={ev.id}
        data-color={ev.color ?? ""}
        data-look={ev.look}
        data-series={ev.series || undefined}
        data-all-day={ev.days ? true : undefined}
        onDragStart={(e) => {
          if (!movable) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData(DRAG_TYPE, ev.id);
          e.dataTransfer.setData(FROM_TYPE, dayKey(day));
          e.dataTransfer.effectAllowed = "move";
        }}
        onClick={(e) => onOpen(ev, e.currentTarget)}
        className={className}
        style={eventTint(ev.color, 14, ev.look)}
      >
        {body}
      </button>
    );
  };

  return (
    <div className="udc:flex udc:min-h-0 udc:flex-1 udc:flex-col" data-testid="cal-month">
      <div className="udc:grid udc:grid-cols-7 udc:border-b udc:border-border udc:bg-surface">
        {weekdays.map((d) => (
          <div
            key={dayKey(d)}
            className="udc:border-l udc:border-border udc:py-1.5 udc:text-center udc:text-[11px] udc:font-medium udc:text-muted-foreground udc:uppercase udc:first:border-l-0"
          >
            {formatDay(d, intlLocale, { weekday: "short" })}
          </div>
        ))}
      </div>
      <div
        className="udc:grid udc:min-h-0 udc:flex-1 udc:grid-cols-7 udc:overflow-y-auto"
        style={{ gridAutoRows: "minmax(7rem, 1fr)" }}
      >
        {win.days.map((day) => {
          const key = dayKey(day);
          const list = monthCellEvents(events, day, timeZone);
          const outside = day.m !== win.anchor.m;
          const hidden = list.length - max;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: a drop target for chips; the day button is the keyboard way in
            <div
              key={key}
              data-testid="cal-month-cell"
              data-day={key}
              data-count={list.length}
              onDragOver={(e) => {
                if (readOnly || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                setOver(key);
              }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const ev = byId.get(e.dataTransfer.getData(DRAG_TYPE));
                const from = parseDayKey(e.dataTransfer.getData(FROM_TYPE)) ?? day;
                if (ev && !readOnly && ev.editable) onMoveToDay(ev, day, from);
              }}
              className={cn(
                "udc:flex udc:min-w-0 udc:flex-col udc:gap-0.5 udc:border-b udc:border-l udc:border-border udc:p-1 udc:[&:nth-child(7n+1)]:border-l-0",
                outside && "udc:bg-muted/40",
                over === key && "udc:bg-selected",
              )}
            >
              <button
                type="button"
                data-testid="cal-month-day"
                onClick={() => onDay(day)}
                className={cn(
                  "udc:mb-0.5 udc:grid udc:h-6 udc:min-w-6 udc:place-items-center udc:self-start udc:rounded-full udc:px-1 udc:text-xs udc:font-semibold udc:tabular-nums udc:hover:bg-hover",
                  outside && "udc:text-muted-foreground",
                  sameDay(day, today) &&
                    "udc:bg-primary udc:text-primary-foreground udc:hover:bg-primary",
                )}
              >
                {day.d === 1
                  ? formatDay(day, intlLocale, { day: "numeric", month: "short" })
                  : day.d}
              </button>
              {list.slice(0, max).map((ev) => chip(ev, day))}
              {hidden > 0 ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      data-testid="cal-more"
                      className="udc:self-start udc:rounded-sm udc:px-1 udc:text-[11px] udc:font-medium udc:text-muted-foreground udc:hover:bg-hover udc:hover:text-foreground"
                    >
                      {t("APP", "CAL_MORE", { n: hidden })}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="udc:w-64 udc:p-2" data-testid="cal-more-popover">
                    <div className="udc:mb-1.5 udc:px-1 udc:text-xs udc:font-semibold">
                      {formatDay(day, intlLocale, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}
                    </div>
                    <div className="udc:flex udc:max-h-72 udc:flex-col udc:gap-0.5 udc:overflow-y-auto">
                      {list.map((ev) => chip(ev, day, true))}
                    </div>
                  </PopoverContent>
                </Popover>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
