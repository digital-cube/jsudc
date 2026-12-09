import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { type CivilDay, dayKey, formatDay, formatTime, sameDay } from "../time/zoned.js";
import { eventTint, SeriesMark, titleLook } from "./EventBlock.js";
import { agendaDays, type CalendarEvent, type CalendarWindow, isAllDay } from "./model.js";

/**
 * The `agenda` preset: the window's days as a list, each with its events (all-day first, then by
 * start), days without events left out, and "nothing in this period" for an empty window. A row
 * opens the event's detail as a block does; nothing is dragged and nothing is created here.
 */
export function AgendaList({
  win,
  events,
  timeZone,
  today,
  hideEmpty,
  onOpen,
}: {
  win: CalendarWindow;
  events: CalendarEvent[];
  timeZone: string;
  today: CivilDay;
  /**
   * Say nothing of an empty window: it is still being fetched, or the filter's empty state
   * already says so.
   */
  hideEmpty: boolean;
  onOpen: (ev: CalendarEvent, el: HTMLElement) => void;
}) {
  const { t, intlLocale } = useI18n();
  const days = agendaDays(events, win.days, timeZone);

  if (days.length === 0) {
    return (
      <div className="udc:flex udc:min-h-0 udc:flex-1 udc:flex-col" data-testid="cal-agenda">
        {hideEmpty ? null : (
          <div
            data-testid="cal-agenda-empty"
            className="udc:p-10 udc:text-center udc:text-sm udc:text-muted-foreground"
          >
            {t("APP", "CAL_AGENDA_EMPTY")}
          </div>
        )}
      </div>
    );
  }

  const row = (ev: CalendarEvent) => {
    const allDay = isAllDay(ev, timeZone);
    const when = allDay
      ? t("APP", "CAL_ALL_DAY")
      : `${formatTime(ev.start, intlLocale, timeZone)} – ${formatTime(ev.end, intlLocale, timeZone)}`;
    const busy = ev.look === "busy";
    const className = cn(
      "udc-calendar-event",
      "udc:flex udc:w-full udc:min-w-0 udc:items-baseline udc:gap-3 udc:rounded-md udc:border-l-[3px] udc:px-2.5 udc:py-1.5 udc:text-left udc:text-sm udc:text-foreground",
      busy
        ? "udc:cursor-default"
        : "udc:cursor-pointer udc:hover:brightness-95 udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:outline-none",
    );
    const body = (
      <>
        <span
          data-testid="cal-agenda-time"
          className="udc:w-36 udc:shrink-0 udc:text-xs udc:whitespace-nowrap udc:text-muted-foreground udc:tabular-nums"
        >
          {when}
        </span>
        <SeriesMark ev={ev} label={t("APP", "CAL_SERIES")} />
        <span
          data-testid="cal-agenda-title"
          className="udc:truncate udc:font-medium"
          style={titleLook(ev.look)}
        >
          {ev.title}
        </span>
      </>
    );
    const data = {
      "data-testid": "cal-agenda-event",
      "data-event-id": ev.id,
      "data-all-day": allDay || undefined,
      "data-color": ev.color ?? "",
      "data-look": ev.look,
      "data-series": ev.series || undefined,
    };
    // A busy row opens nothing: there is nothing of it to show.
    return (
      <li key={ev.id}>
        {busy ? (
          <div {...data} className={className} style={eventTint(ev.color, 12, ev.look)}>
            {body}
          </div>
        ) : (
          <button
            type="button"
            {...data}
            aria-label={`${ev.title}, ${when}`}
            onClick={(e) => onOpen(ev, e.currentTarget)}
            className={className}
            style={eventTint(ev.color, 12, ev.look)}
          >
            {body}
          </button>
        )}
      </li>
    );
  };

  return (
    <div
      className="udc:min-h-0 udc:flex-1 udc:overflow-y-auto udc:px-3 udc:py-2"
      data-testid="cal-agenda"
    >
      {days.map(({ day, events: list }) => {
        const key = dayKey(day);
        const isToday = sameDay(day, today);
        return (
          <section
            key={key}
            data-testid="cal-agenda-day"
            data-day={key}
            data-today={isToday || undefined}
            aria-label={formatDay(day, intlLocale, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            className="udc:grid udc:grid-cols-[4.5rem_1fr] udc:gap-3 udc:border-b udc:border-border udc:py-2 udc:last:border-b-0"
          >
            <div className="udc:flex udc:items-center udc:gap-1.5 udc:self-start">
              <span
                data-testid="cal-agenda-date"
                className={cn(
                  "udc:grid udc:h-7 udc:min-w-7 udc:place-items-center udc:rounded-full udc:px-1 udc:text-base udc:font-semibold udc:tabular-nums",
                  isToday && "udc:bg-primary udc:text-primary-foreground",
                )}
              >
                {day.d}
              </span>
              <span className="udc:flex udc:flex-col udc:text-[10.5px] udc:leading-tight udc:font-medium udc:text-muted-foreground udc:uppercase">
                <span>{formatDay(day, intlLocale, { weekday: "short" })}</span>
                <span>{formatDay(day, intlLocale, { month: "short" })}</span>
              </span>
            </div>
            <ul className="udc:flex udc:min-w-0 udc:flex-col udc:gap-1">{list.map(row)}</ul>
          </section>
        );
      })}
    </div>
  );
}
