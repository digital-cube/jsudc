import type { CalendarOptions } from "@jsudc/core";
import { ClockArrowDown, ClockArrowUp } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import {
  addDays,
  type CivilDay,
  dayKey,
  formatDay,
  formatTime,
  isoInZone,
  minuteOfDay,
  offsetLabel,
  sameDay,
  startOfDay,
  zonedFormat,
} from "../time/zoned.js";
import { useUiKit } from "../ui-kit/context.js";
import { EventBlock, eventTint, SeriesMark, titleLook } from "./EventBlock.js";
import { type CalendarHostOptions, shadedMinutes } from "./host.js";
import {
  allDayBars,
  type CalendarEvent,
  type CalendarWindow,
  type ClockChange,
  clockChangeOn,
  clockChangeSpan,
  type DragKind,
  dragDays,
  dragResult,
  type EventDays,
  eventsOnDay,
  eventTimeLabel,
  instantAt,
  isAllDay,
  layoutDayLanes,
  sameDays,
  segmentOf,
  verticalSpan,
  wallTimeText,
  withDays,
} from "./model.js";

/** Pixels the pointer travels before a press becomes a drag (below it, a click). */
const DRAG_THRESHOLD = 4;
const GUTTER = "udc:w-16";

interface Drag {
  id: string;
  kind: DragKind;
  x: number;
  y: number;
  col: number;
  moved: boolean;
}

export interface TimeGridProps {
  win: CalendarWindow;
  events: CalendarEvent[];
  opts: CalendarOptions;
  timeZone: string;
  today: CivilDay;
  now: number;
  readOnly: boolean;
  creatable: boolean;
  /** A block dropped: `kind` is `move` for its body, `resize` for an edge. */
  onMove: (ev: CalendarEvent, start: number, end: number, kind: "move" | "resize") => void;
  onOpen: (ev: CalendarEvent, el: HTMLElement) => void;
  onCreate: (title: string, start: number) => void;
  onDay: (day: CivilDay) => void;
  /** A click on an empty day of the all-day row adds an all-day event (`all_day_field`). */
  allDayCreatable?: boolean;
  /** An all-day bar (one with dates) moved or resized: its new dates. */
  onMoveDays?: (ev: CalendarEvent, days: EventDays, kind: "move" | "resize") => void;
  /** An all-day event of `day`, from the all-day row. */
  onCreateAllDay?: (title: string, day: CivilDay) => void;
  /** The host's `calendar` prop: `workingWindows` decides the shading per day. */
  host?: CalendarHostOptions | undefined;
}

/**
 * Day / work week / week (/ two weeks): a column per day, an hour row per
 * hour of the zone's clock, events as blocks in overlap lanes. An event
 * across midnight (shorter than a day) is a segment in each column it
 * touches, clipped at 00:00 / 24:00. Drag a block (any segment) to move the
 * whole event (across days too), keeping its length; the top edge of its
 * first segment or the bottom edge of its last to resize it; Escape cancels. A click on a block opens it, a click on empty time adds one.
 *
 * The day the display zone changes its offset keeps its 24 equal hour rows (drag, resize and the
 * now line count on them): its header carries a mark with the new offset, the wall time the
 * clocks skip is hatched and labelled as not existing, the one they repeat is labelled with both
 * offsets, and the events in it are set side by side by where they are drawn (`layoutDayLanes`).
 *
 * The all-day row above the grid: an all-day event with dates (`all_day_field`) drags sideways
 * to other days and resizes by its ends, a day at a time; a click on an empty day of the row adds
 * an all-day event of that day. Dragging between the all-day row and the grid is not a thing.
 */
export function TimeGrid(props: TimeGridProps) {
  const { win, opts, timeZone, today, now, readOnly, creatable } = props;
  const { t, intlLocale } = useI18n();
  const hh = opts.hour_height_px;
  const scrollRef = useRef<HTMLDivElement>(null);
  const colsRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [preview, setPreview] = useState<{ id: string; start: number; end: number } | null>(null);
  const [draft, setDraft] = useState<{ day: CivilDay; minutes: number } | null>(null);
  const [allDayDraft, setAllDayDraft] = useState<CivilDay | null>(null);
  const n = win.days.length;

  // Open where the day starts to matter.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, (opts.scroll_to_hour ?? opts.business_hours[0]) * hh - 8);
  }, [opts.scroll_to_hour, opts.business_hours, hh]);

  const shown = useMemo(
    () =>
      preview
        ? props.events.map((e) => (e.id === preview.id ? { ...e, ...preview } : e))
        : props.events,
    [props.events, preview],
  );
  const allDay = shown.filter((e) => isAllDay(e, timeZone));
  const timed = shown.filter((e) => !isAllDay(e, timeZone));

  // --- drag ------------------------------------------------------------------------------
  const colAt = (x: number) => {
    const rect = colsRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.min(n - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * n)));
  };

  const startDrag = (e: ReactPointerEvent<HTMLElement>, ev: CalendarEvent, kind: DragKind) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setDraft(null);
    setDrag({
      id: ev.id,
      kind,
      x: e.clientX,
      y: e.clientY,
      col: colAt(e.clientX),
      moved: false,
    });
  };

  // The latest props for the document listeners, without re-binding them on every render.
  const live = useRef({ props, drag, preview });
  const dropClick = useRef(false);
  live.current = { props, drag, preview };

  // biome-ignore lint/correctness/useExhaustiveDependencies: bound once per drag; `live` has the rest
  useEffect(() => {
    if (!drag) return;
    const ev = live.current.props.events.find((x) => x.id === drag.id);
    if (!ev) return;
    const where = (x: number, y: number) =>
      dragResult(
        ev,
        drag.kind,
        ((y - drag.y) / hh) * 60,
        drag.kind === "move" ? colAt(x) - drag.col : 0,
        opts,
        timeZone,
      );
    const onMove = (e: PointerEvent) => {
      const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) >= DRAG_THRESHOLD;
      if (!far && !live.current.drag?.moved) return;
      // The collection, or this row (`editable_field`, a busy block), does not move.
      if (readOnly || !ev.editable) return;
      if (!live.current.drag?.moved) setDrag((d) => (d ? { ...d, moved: true } : d));
      setPreview({ id: ev.id, ...where(e.clientX, e.clientY) });
    };
    const finish = (e: PointerEvent) => {
      const { drag: d, preview: p } = live.current;
      setDrag(null);
      setPreview(null);
      // A press without a drag is a click: the block's own click opens it.
      if (!d?.moved) return;
      // The click the browser sends after this pointerup is the end of a drag, not a click.
      dropClick.current = true;
      setTimeout(() => {
        dropClick.current = false;
      }, 0);
      const next = p ?? { id: ev.id, ...where(e.clientX, e.clientY) };
      if (next.start !== ev.start || next.end !== ev.end) {
        live.current.props.onMove(ev, next.start, next.end, d.kind === "move" ? "move" : "resize");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setDrag(null);
      setPreview(null);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", finish);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", finish);
      document.removeEventListener("keydown", onKey);
    };
  }, [drag?.id, drag?.kind]);

  // --- create ------------------------------------------------------------------------------
  const onEmptyClick = (e: React.MouseEvent<HTMLDivElement>, day: CivilDay) => {
    if (!creatable || readOnly || e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const minutes = ((e.clientY - rect.top) / hh) * 60;
    setAllDayDraft(null);
    setDraft({ day, minutes: Math.floor(minutes / opts.snap_minutes) * opts.snap_minutes });
  };

  const hours = Array.from({ length: 24 }, (_, h) => h);
  const hourLabel = (h: number) =>
    zonedFormat(intlLocale, "UTC", { hour: "numeric", minute: "2-digit" }).format(
      Date.UTC(2000, 0, 1, h),
    );
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const clockText = (change: ClockChange) =>
    t("APP", change.forward ? "CAL_CLOCK_FORWARD" : "CAL_CLOCK_BACK", {
      from: wallTimeText(change.from, intlLocale),
      to: wallTimeText(change.to, intlLocale),
      offset: offsetLabel(change.after),
    });

  return (
    <div className="udc:flex udc:min-h-0 udc:flex-1 udc:flex-col" data-testid="cal-timegrid">
      {/* Day headers */}
      <div className="udc:flex udc:border-b udc:border-border udc:bg-surface">
        <div className={cn(GUTTER, "udc:shrink-0")} />
        <div className="udc:grid udc:flex-1" style={cols}>
          {win.days.map((day) => {
            const isToday = sameDay(day, today);
            const change = clockChangeOn(day, timeZone);
            return (
              <button
                key={dayKey(day)}
                type="button"
                data-testid="cal-day-header"
                data-day={dayKey(day)}
                data-today={isToday || undefined}
                onClick={() => props.onDay(day)}
                className="udc:flex udc:flex-wrap udc:items-baseline udc:justify-center udc:gap-x-1.5 udc:gap-y-0.5 udc:border-l udc:border-border udc:py-2 udc:text-xs udc:text-muted-foreground udc:hover:bg-hover"
              >
                <span className="udc:font-medium udc:uppercase">
                  {formatDay(day, intlLocale, { weekday: "short" })}
                </span>
                <span
                  className={cn(
                    "udc:grid udc:h-6 udc:min-w-6 udc:place-items-center udc:rounded-full udc:px-1 udc:text-[13px] udc:font-semibold udc:text-foreground udc:tabular-nums",
                    isToday && "udc:bg-primary udc:text-primary-foreground",
                  )}
                >
                  {day.d}
                </span>
                {change ? <ClockChangeMark change={change} text={clockText(change)} /> : null}
              </button>
            );
          })}
        </div>
      </div>

      {allDay.length > 0 || (props.allDayCreatable && !readOnly) ? (
        <AllDayRow
          win={win}
          events={allDay}
          timeZone={timeZone}
          label={t("APP", "CAL_ALL_DAY")}
          readOnly={readOnly}
          creatable={!!props.allDayCreatable && !readOnly}
          draft={allDayDraft}
          placeholder={t("APP", "CAL_NEW_PLACEHOLDER")}
          onDraft={(day) => {
            setDraft(null);
            setAllDayDraft(day);
          }}
          onCreate={(title, day) => {
            setAllDayDraft(null);
            props.onCreateAllDay?.(title, day);
          }}
          onMoveDays={props.onMoveDays}
          onOpen={props.onOpen}
        />
      ) : null}

      <div
        ref={scrollRef}
        className="udc-scroll-thin udc:relative udc:min-h-0 udc:flex-1 udc:overflow-y-auto"
      >
        <div className="udc:flex" style={{ height: 24 * hh }}>
          <div className={cn(GUTTER, "udc:relative udc:shrink-0")}>
            {hours.map((h) =>
              h === 0 ? null : (
                <div
                  key={h}
                  className="udc:absolute udc:right-2 udc:-translate-y-1/2 udc:text-[10.5px] udc:whitespace-nowrap udc:text-muted-foreground udc:tabular-nums"
                  style={{ top: h * hh }}
                  data-testid="cal-hour-label"
                >
                  {hourLabel(h)}
                </div>
              ),
            )}
          </div>
          <div ref={colsRef} className="udc:relative udc:grid udc:flex-1" style={cols}>
            {win.days.map((day) => {
              const dayEvents = eventsOnDay(timed, day, timeZone);
              // From where they are drawn: on the night the clocks go back, an hour holds two.
              const lanes = layoutDayLanes(dayEvents, day, timeZone);
              const change = clockChangeOn(day, timeZone);
              const from = startOfDay(day, timeZone);
              const nowHere =
                opts.show_now_line && now >= from && now < startOfDay(addDays(day, 1), timeZone);
              return (
                // biome-ignore lint/a11y/noStaticElementInteractions: a click on empty time adds an event; the form is keyboard reachable
                // biome-ignore lint/a11y/useKeyWithClickEvents: as above
                <div
                  key={dayKey(day)}
                  data-testid="cal-day-column"
                  data-day={dayKey(day)}
                  onClick={(e) => onEmptyClick(e, day)}
                  className={cn(
                    "udc:relative udc:border-l udc:border-border",
                    creatable && !readOnly && "udc:cursor-cell",
                  )}
                  style={{
                    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${hh - 1}px, var(--border) ${hh - 1}px, var(--border) ${hh}px)`,
                  }}
                >
                  {/* Outside the working windows (the host's, else business hours): shaded. */}
                  {shadedMinutes(props.host, day, timeZone, opts.business_hours).map(
                    ([from, to]) => (
                      <div
                        key={from}
                        data-testid="cal-off-hours"
                        data-from={from}
                        data-to={to}
                        className="udc:pointer-events-none udc:absolute udc:inset-x-0 udc:bg-muted/55"
                        style={{ top: (from / 60) * hh, height: ((to - from) / 60) * hh }}
                      />
                    ),
                  )}
                  {change ? <ClockChangeBand change={change} hourHeight={hh} /> : null}
                  {dayEvents.map((ev) => {
                    const span = verticalSpan(ev, day, timeZone);
                    const lane = lanes.get(ev.id) ?? { lane: 0, lanes: 1 };
                    const dragging = drag?.id === ev.id && drag.moved;
                    return (
                      <EventBlock
                        key={ev.id}
                        ev={ev}
                        readOnly={readOnly || !ev.editable}
                        dragging={dragging}
                        segment={segmentOf(ev, day, timeZone)}
                        timeLabel={eventTimeLabel(ev, intlLocale, timeZone)}
                        startIso={isoInZone(ev.start, timeZone)}
                        style={{
                          top: (span.top / 60) * hh,
                          height: Math.max(((span.bottom - span.top) / 60) * hh, 18),
                          left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
                          width: `calc(${100 / lane.lanes}% - 4px)`,
                        }}
                        seriesLabel={t("APP", "CAL_SERIES")}
                        onPointerDown={(e, kind) => startDrag(e, ev, kind)}
                        onOpen={(el) => !dropClick.current && props.onOpen(ev, el)}
                      />
                    );
                  })}
                  {nowHere ? (
                    <div
                      data-testid="cal-now-line"
                      className="udc:pointer-events-none udc:absolute udc:inset-x-0 udc:z-20 udc:h-0.5 udc:bg-sem-danger"
                      style={{ top: (minuteOfDay(now, timeZone) / 60) * hh }}
                    >
                      <div className="udc:absolute udc:-top-[3px] udc:-left-1 udc:size-2 udc:rounded-full udc:bg-sem-danger" />
                    </div>
                  ) : null}
                  {draft && sameDay(draft.day, day) ? (
                    <CreateForm
                      style={{ top: (draft.minutes / 60) * hh }}
                      label={formatTime(
                        instantAt(day, draft.minutes, timeZone),
                        intlLocale,
                        timeZone,
                      )}
                      placeholder={t("APP", "CAL_NEW_PLACEHOLDER")}
                      onCancel={() => setDraft(null)}
                      onSubmit={(title) => {
                        setDraft(null);
                        props.onCreate(title, instantAt(day, draft.minutes, timeZone));
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A day header's mark of a clock change: an arrow and the new offset (`UTC+2`), the change in
 * words for a pointer's tooltip and a screen reader ("Clocks go forward 2:00 → 3:00, now UTC+2").
 */
function ClockChangeMark({ change, text }: { change: ClockChange; text: string }) {
  const Icon = change.forward ? ClockArrowUp : ClockArrowDown;
  return (
    <span
      data-testid="cal-clock-change"
      data-direction={change.forward ? "forward" : "back"}
      title={text}
      className="udc:inline-flex udc:items-center udc:gap-0.5 udc:self-center udc:rounded-full udc:bg-sem-warning-bg udc:px-1.5 udc:py-px udc:text-[10px] udc:font-medium udc:whitespace-nowrap udc:text-sem-warning udc:normal-case udc:tabular-nums"
    >
      <Icon aria-hidden className="udc:size-3 udc:shrink-0" />
      <span aria-hidden>{offsetLabel(change.after)}</span>
      <span className="udc:sr-only">{text}</span>
    </span>
  );
}

/**
 * The wall time a clock change touches, over its rows of a day column: going forward, hatched and
 * labelled as not existing ("2:00–3:00 does not exist"); going back, tinted and labelled with
 * both offsets ("2:00 UTC+2 / UTC+1", "happens twice" in its tooltip). Clicks go through it.
 */
function ClockChangeBand({ change, hourHeight }: { change: ClockChange; hourHeight: number }) {
  const { t, intlLocale } = useI18n();
  const span = clockChangeSpan(change);
  const from = wallTimeText(span.top, intlLocale);
  const to = wallTimeText(span.bottom, intlLocale);
  const style = {
    top: (span.top / 60) * hourHeight,
    height: ((span.bottom - span.top) / 60) * hourHeight,
  };
  const label =
    "udc:block udc:truncate udc:px-1 udc:pt-0.5 udc:text-[10px] udc:leading-tight udc:font-medium udc:text-sem-warning udc:tabular-nums";
  if (change.forward) {
    const text = t("APP", "CAL_CLOCK_SKIPPED", { from, to });
    return (
      <div
        data-testid="cal-clock-skipped"
        title={text}
        className="udc:pointer-events-none udc:absolute udc:inset-x-0 udc:overflow-hidden udc:border-y udc:border-dashed udc:border-sem-warning/50"
        style={{
          ...style,
          backgroundImage:
            "repeating-linear-gradient(135deg, var(--sem-warning-bg) 0 5px, transparent 5px 10px)",
        }}
      >
        <span className={label}>{text}</span>
      </div>
    );
  }
  return (
    <div
      data-testid="cal-clock-repeated"
      title={t("APP", "CAL_CLOCK_TWICE", { from, to })}
      className="udc:pointer-events-none udc:absolute udc:inset-x-0 udc:overflow-hidden udc:border-y udc:border-dashed udc:border-sem-warning/50 udc:bg-sem-warning-bg/50"
      style={style}
    >
      <span className={label}>
        {`${from} ${offsetLabel(change.before)} / ${offsetLabel(change.after)}`}
      </span>
    </div>
  );
}

function CreateForm({
  style,
  inline = false,
  testId = "cal-create",
  label,
  placeholder,
  onSubmit,
  onCancel,
}: {
  style: React.CSSProperties;
  /** In the all-day row's grid, not over a column's time. */
  inline?: boolean;
  testId?: string;
  label: string;
  placeholder: string;
  onSubmit: (title: string) => void;
  onCancel: () => void;
}) {
  const { Input } = useUiKit();
  const [title, setTitle] = useState("");
  return (
    <form
      data-testid={testId}
      className={cn(
        "udc:z-30 udc:rounded-md udc:border udc:border-primary/50 udc:bg-surface-raised udc:p-1.5 udc:shadow-lg",
        inline ? "udc:mx-0.5" : "udc:absolute udc:inset-x-1",
      )}
      style={style}
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) onSubmit(title.trim());
      }}
    >
      <div className="udc:mb-1 udc:px-0.5 udc:text-[10.5px] udc:font-medium udc:text-muted-foreground udc:tabular-nums">
        {label}
      </div>
      <Input
        autoFocus
        data-testid="cal-create-title"
        value={title}
        placeholder={placeholder}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
        onBlur={() => !title.trim() && onCancel()}
        className="udc:h-7 udc:text-xs"
      />
    </form>
  );
}

interface DayDrag {
  id: string;
  kind: DragKind;
  x: number;
  col: number;
  moved: boolean;
}

/**
 * All-day events (a day or longer, or flagged all-day), as bars across the day columns they
 * cover. A bar with dates drags sideways a day at a time and resizes by its ends; a click on an
 * empty day adds an all-day event there.
 */
function AllDayRow({
  win,
  events,
  timeZone,
  label,
  readOnly,
  creatable,
  draft,
  placeholder,
  onDraft,
  onCreate,
  onMoveDays,
  onOpen,
}: {
  win: CalendarWindow;
  events: CalendarEvent[];
  timeZone: string;
  label: string;
  readOnly: boolean;
  creatable: boolean;
  draft: CivilDay | null;
  placeholder: string;
  onDraft: (day: CivilDay | null) => void;
  onCreate: (title: string, day: CivilDay) => void;
  onMoveDays?: (ev: CalendarEvent, days: EventDays, kind: "move" | "resize") => void;
  onOpen: (ev: CalendarEvent, el: HTMLElement) => void;
}) {
  const { t, intlLocale } = useI18n();
  const n = win.days.length;
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DayDrag | null>(null);
  const [preview, setPreview] = useState<{ id: string; days: EventDays } | null>(null);
  const dropClick = useRef(false);

  const shown = preview
    ? events.map((e) => (e.id === preview.id ? withDays(e, preview.days, timeZone) : e))
    : events;
  const placed = allDayBars(shown, win, timeZone);
  const rowCount = placed.reduce((m, p) => Math.max(m, p.r + 1), 0);

  const colAt = (x: number) => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.min(n - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * n)));
  };
  const movable = (ev: CalendarEvent) => !readOnly && ev.editable && !!ev.days && !!onMoveDays;

  const startDrag = (e: ReactPointerEvent<HTMLElement>, ev: CalendarEvent, kind: DragKind) => {
    if (e.button !== 0 || !movable(ev)) return;
    e.stopPropagation();
    onDraft(null);
    setDrag({ id: ev.id, kind, x: e.clientX, col: colAt(e.clientX), moved: false });
  };

  const live = useRef({ events, drag, preview, onMoveDays });
  live.current = { events, drag, preview, onMoveDays };

  // biome-ignore lint/correctness/useExhaustiveDependencies: bound once per drag; `live` has the rest
  useEffect(() => {
    if (!drag) return;
    const ev = live.current.events.find((x) => x.id === drag.id);
    const days = ev?.days;
    if (!ev || !days) return;
    const where = (x: number) => dragDays(days, drag.kind, colAt(x) - drag.col);
    const onMove = (e: PointerEvent) => {
      const far = Math.abs(e.clientX - drag.x) >= DRAG_THRESHOLD;
      if (!far && !live.current.drag?.moved) return;
      if (!live.current.drag?.moved) setDrag((d) => (d ? { ...d, moved: true } : d));
      setPreview({ id: ev.id, days: where(e.clientX) });
    };
    const finish = (e: PointerEvent) => {
      const { drag: d, preview: p } = live.current;
      setDrag(null);
      setPreview(null);
      if (!d?.moved) return;
      dropClick.current = true;
      setTimeout(() => {
        dropClick.current = false;
      }, 0);
      const next = p?.days ?? where(e.clientX);
      if (!sameDays(next, days)) {
        live.current.onMoveDays?.(ev, next, d.kind === "move" ? "move" : "resize");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setDrag(null);
      setPreview(null);
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", finish);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", finish);
      document.removeEventListener("keydown", onKey);
    };
  }, [drag?.id, drag?.kind]);

  const onEmptyClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!creatable || e.target !== e.currentTarget) return;
    onDraft(win.days[colAt(e.clientX)] ?? null);
  };
  const draftCol = draft ? win.days.findIndex((d) => sameDay(d, draft)) : -1;

  return (
    <div
      className="udc:flex udc:border-b udc:border-border udc:bg-surface"
      data-testid="cal-all-day"
    >
      <div
        className={cn(
          GUTTER,
          "udc:shrink-0 udc:px-1 udc:py-1.5 udc:text-right udc:text-[10px] udc:leading-tight udc:text-muted-foreground",
        )}
      >
        {label}
      </div>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a click on an empty day adds an all-day event */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: as the time grid's columns */}
      <div
        ref={gridRef}
        data-testid="cal-all-day-grid"
        onClick={onEmptyClick}
        className={cn(
          "udc:grid udc:min-h-7 udc:flex-1 udc:gap-y-0.5 udc:py-1",
          creatable && "udc:cursor-cell",
        )}
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {placed.map(({ ev, a, b, r, before, after }) => {
          const style = {
            gridColumn: `${a + 1} / ${b + 2}`,
            gridRow: r + 1,
            ...eventTint(ev.color, 20, ev.look),
            ...titleLook(ev.look),
          };
          const canMove = movable(ev);
          const className = cn(
            "udc-calendar-event",
            "udc:relative udc:mx-0.5 udc:truncate udc:rounded-sm udc:border-l-[3px] udc:px-1.5 udc:py-0.5 udc:text-left udc:text-[11px] udc:font-medium udc:text-foreground",
            canMove && "udc:cursor-grab udc:touch-none",
            drag?.id === ev.id && drag.moved && "udc:opacity-80 udc:shadow-md",
          );
          const data = {
            "data-testid": "cal-all-day-event",
            "data-event-id": ev.id,
            "data-look": ev.look,
            "data-series": ev.series || undefined,
            "data-first": ev.days ? dayKey(ev.days.first) : undefined,
            "data-last": ev.days ? dayKey(ev.days.last) : undefined,
          };
          // A busy bar opens nothing.
          return ev.look === "busy" ? (
            <div key={ev.id} {...data} className={className} style={style}>
              {ev.series ? (
                <>
                  <SeriesMark ev={ev} label={t("APP", "CAL_SERIES")} />{" "}
                </>
              ) : null}
              {ev.title}
            </div>
          ) : (
            <button
              key={ev.id}
              type="button"
              {...data}
              onPointerDown={(e) => startDrag(e, ev, "move")}
              onClick={(e) => !dropClick.current && onOpen(ev, e.currentTarget)}
              className={className}
              style={style}
            >
              {canMove && !before ? (
                <span
                  data-testid="cal-all-day-resize-start"
                  aria-hidden
                  onPointerDown={(e) => startDrag(e, ev, "resize-start")}
                  className="udc:absolute udc:inset-y-0 udc:-left-[3px] udc:w-1.5 udc:cursor-ew-resize"
                />
              ) : null}
              {ev.series ? (
                <>
                  <SeriesMark ev={ev} label={t("APP", "CAL_SERIES")} />{" "}
                </>
              ) : null}
              {ev.title}
              {canMove && !after ? (
                <span
                  data-testid="cal-all-day-resize-end"
                  aria-hidden
                  onPointerDown={(e) => startDrag(e, ev, "resize-end")}
                  className="udc:absolute udc:inset-y-0 udc:right-0 udc:w-1.5 udc:cursor-ew-resize"
                />
              ) : null}
            </button>
          );
        })}
        {draft && draftCol >= 0 ? (
          <CreateForm
            inline
            testId="cal-all-day-create"
            style={{ gridColumn: `${draftCol + 1} / ${draftCol + 2}`, gridRow: rowCount + 1 }}
            label={formatDay(draft, intlLocale, {
              weekday: "short",
              day: "numeric",
              month: "short",
            })}
            placeholder={placeholder}
            onCancel={() => onDraft(null)}
            onSubmit={(title) => onCreate(title, draft)}
          />
        ) : null}
      </div>
    </div>
  );
}
