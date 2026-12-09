// The time grid (day, work week, week, two weeks) on a phone (spec 2026-11-30 §5.4): hour rows of
// `hour_height_px` dp, the time outside the working windows shaded (the host's `workingWindows`,
// else `business_hours`), the now line, the all-day row, events in overlap lanes (`layoutLanes`),
// opened at `scroll_to_hour`. One day fills the pane; more show as many columns of at least
// 96 dp as fit and scroll sideways through the rest, the day headers and the all-day row moving
// with them.
//
// Moves. A long-press lifts an event (it is selected: its two handles show) and, without letting
// go, moves it, across days too; a handle of the selected event resizes it. The grid then takes
// the touch (the responder system, as the kanban's board: the scroll views stop under the finger)
// and draws the event where `dragResult` puts it — snapped to `snap_minutes`, never shorter than
// `min_event_minutes` — and the drop hands that to the renderer. An event across midnight (shorter
// than a day) is a segment in each column it touches, clipped at 00:00 / 24:00 (`eventsOnDay`,
// `verticalSpan`); any segment lifts the whole event, the first has the start handle, the last
// the end handle (`segmentOf`). A tap on empty time opens the
// new-event sheet; a tap on an event its detail.
//
// The day the display zone changes its offset keeps its 24 equal hour rows, as the web's: the day
// header carries a mark with the new offset, the wall time the clocks skip is hatched and
// labelled as not existing, the one they repeat is labelled with both offsets, and the events in
// it are set side by side by where they are drawn (`layoutDayLanes`). An event kept in a zone of
// its own (`zone_field`) adds its own wall time to its label (`eventTimeLabel`).
//
// The all-day row: bars over the days they cover (`allDayBars`; an all-day event with dates, from
// `all_day_field`, by its dates in every zone). With `all_day_field` the row is there even
// empty, and a tap on an empty day of it opens the new-event sheet for an all-day event of that
// day. An all-day event moves through its detail's "Move…" (`MoveDaysSheet`), a day at a time.
import type { CalendarOptions } from "@jsudc/core";
import {
  addDays,
  allDayBars,
  type CalendarEvent,
  type CalendarHostOptions,
  type CalendarWindow,
  type CivilDay,
  type ClockChange,
  clockChangeOn,
  clockChangeSpan,
  type DragKind,
  dayKey,
  eventsOnDay,
  eventTimeLabel,
  formatDay,
  isAllDay,
  isoInZone,
  layoutDayLanes,
  minuteOfDay,
  offsetLabel,
  sameDay,
  segmentOf,
  shadedMinutes,
  startOfDay,
  verticalSpan,
  wallTimeText,
  zonedFormat,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { Hatch, lookBorder, lookTint, lookTitle, SeriesMark, seriesLabel } from "./look.js";
import {
  blockFrame,
  type DragStart,
  GUTTER,
  gestureResult,
  gridColumns,
  laneFrame,
  openingScroll,
  swipeStep,
  tapMinutes,
} from "./model.js";
import { useSwipe } from "./swipe.js";

/** The handles' height on a selected event, dp; their touch area reaches further. */
const HANDLE = 14;
const HANDLE_SLOP = 14;
/** The tint of an event's fill over the surface. */
const TINT = 0.16;

interface Drag extends DragStart {
  id: string;
  x0: number;
  y0: number;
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
  /** A block dropped: `kind` is `move` for its body, `resize` for a handle. */
  onMove: (ev: CalendarEvent, start: number, end: number, kind: "move" | "resize") => void;
  onOpen: (ev: CalendarEvent) => void;
  onCreate: (day: CivilDay, minutes: number) => void;
  onDay: (day: CivilDay) => void;
  onStep: (dir: 1 | -1) => void;
  /** A tap on an empty day of the all-day row adds an all-day event (`all_day_field`). */
  allDayCreatable?: boolean;
  onCreateAllDay?: (day: CivilDay) => void;
  /** The host's `calendar` prop: `workingWindows` decides the shading per day. */
  host?: CalendarHostOptions | undefined;
}

/**
 * Day / work week / week / two weeks: a column per day, an hour row per hour of the zone's clock.
 */
export function TimeGrid(props: TimeGridProps) {
  const { win, opts, timeZone, today, now, readOnly, creatable } = props;
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const hh = opts.hour_height_px;
  const n = win.days.length;
  const window = useWindowDimensions();
  const [pane, setPane] = useState(window.width);
  const cols = gridColumns(pane, n);
  const { colWidth, visible, total } = cols;
  const scrolls = n > visible;

  // --- sideways: the columns, and the headers and the all-day row with them ---------------------
  const scrollX = useRef(new Animated.Value(0)).current;
  const hScroll = useRef<ScrollViewInstance>(null);
  const windowKey = `${win.preset}:${dayKey(win.days[0] ?? win.anchor)}`;
  // Open on the anchor's column (today, or the day the address names).
  const anchorCol = Math.max(
    0,
    win.days.findIndex((d) => sameDay(d, win.anchor)),
  );
  const firstX = Math.min(anchorCol, n - visible) * colWidth;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per window and width
  useEffect(() => {
    scrollX.setValue(firstX);
    hScroll.current?.scrollTo({ x: firstX, y: 0, animated: false });
  }, [windowKey, colWidth]);
  const shift = Animated.multiply(scrollX, -1);

  // --- down: open where the day starts to matter; keep the place across windows ----------------
  const vScroll = useRef<ScrollViewInstance>(null);
  const opening = useRef(openingScroll(opts, hh)).current;
  useEffect(() => {
    vScroll.current?.scrollTo({ x: 0, y: opening, animated: false });
  }, [opening]);

  // --- drag ----------------------------------------------------------------------------------
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ id: string; start: number; end: number } | null>(null);
  const previewRef = useRef<{ id: string; start: number; end: number } | null>(null);
  /** The grid took the touch (a drag, not a long-press let go). */
  const granted = useRef(false);
  /** A sideways swipe on a one-day grid: the touch's start, then whether it is one. */
  const touch = useRef({ x: 0, y: 0, swipe: false });

  const shown = useMemo(
    () =>
      preview
        ? props.events.map((e) => (e.id === preview.id ? { ...e, ...preview } : e))
        : props.events,
    [props.events, preview],
  );
  const allDay = shown.filter((e) => isAllDay(e, timeZone));
  const timed = shown.filter((e) => !isAllDay(e, timeZone));

  const live = useRef(props);
  live.current = props;

  /** `col`: the column of the segment pressed, which a move's day shift is counted from. */
  const lift = (ev: CalendarEvent, kind: DragKind, col: number, e: GestureResponderEvent) => {
    // The collection, or this row (`editable_field`, a busy block), does not move.
    if (readOnly || !ev.editable) return;
    const d: Drag = {
      id: ev.id,
      kind,
      col,
      x0: e.nativeEvent.pageX,
      y0: e.nativeEvent.pageY,
    };
    granted.current = false;
    dragRef.current = d;
    previewRef.current = null;
    setDrag(d);
    setSelected(ev.id);
  };

  const follow = (pageX: number, pageY: number) => {
    const d = dragRef.current;
    if (!d) return;
    const ev = live.current.events.find((x) => x.id === d.id);
    if (!ev) return;
    const next = gestureResult(
      ev,
      d,
      pageX - d.x0,
      pageY - d.y0,
      { hourHeight: hh, colWidth, columns: n },
      opts,
      timeZone,
    );
    const p = previewRef.current;
    if (p && p.start === next.start && p.end === next.end) return;
    const moved = { id: d.id, ...next };
    previewRef.current = moved;
    setPreview(moved);
  };

  const endDrag = () => {
    dragRef.current = null;
    previewRef.current = null;
    granted.current = false;
    setDrag(null);
    setPreview(null);
  };

  const drop = () => {
    const d = dragRef.current;
    const p = previewRef.current;
    const was = granted.current;
    endDrag();
    if (!d || !p || !was) return;
    const ev = live.current.events.find((x) => x.id === d.id);
    if (ev && (p.start !== ev.start || p.end !== ev.end)) {
      live.current.onMove(ev, p.start, p.end, d.kind === "move" ? "move" : "resize");
    }
  };

  /** The finger left the pressed event or handle before the grid took the touch: no drag. */
  const pressOut = () => {
    if (dragRef.current && !granted.current) endDrag();
  };

  // --- create --------------------------------------------------------------------------------
  const onEmpty = (day: CivilDay, e: GestureResponderEvent) => {
    if (selected) return setSelected(null);
    if (!creatable || readOnly) return;
    props.onCreate(day, tapMinutes(e.nativeEvent.locationY, hh, opts.snap_minutes));
  };

  const swipe = useSwipe(props.onStep);
  const hourLabel = (h: number) =>
    zonedFormat(intlLocale, "UTC", { hour: "numeric", minute: "2-digit" }).format(
      Date.UTC(2000, 0, 1, h),
    );
  const timeLabel = (ev: CalendarEvent) => eventTimeLabel(ev, intlLocale, timeZone);
  const clockText = (change: ClockChange) =>
    t("APP", change.forward ? "CAL_CLOCK_FORWARD" : "CAL_CLOCK_BACK", {
      from: wallTimeText(change.from, intlLocale),
      to: wallTimeText(change.to, intlLocale),
      offset: offsetLabel(change.after),
    });

  const onPane = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== pane) setPane(w);
  };

  return (
    <View testID="cal-timegrid" style={styles.root} onLayout={onPane}>
      {/* Day headers: a tap opens that day; a swipe steps the window. */}
      <View
        style={[styles.strip, { borderBottomColor: c.border, backgroundColor: c.surface }]}
        {...swipe.panHandlers}
      >
        <View style={{ width: GUTTER }} />
        <View style={styles.clip}>
          <Animated.View style={[styles.row, { width: total, transform: [{ translateX: shift }] }]}>
            {win.days.map((day) => {
              const isToday = sameDay(day, today);
              const weekday = formatDay(day, intlLocale, { weekday: "short" });
              const change = clockChangeOn(day, timeZone);
              const dayName = formatDay(day, intlLocale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              });
              return (
                <Pressable
                  key={dayKey(day)}
                  testID={`cal-day-header:${dayKey(day)}`}
                  // Whether it is today, as the web's `data-today`.
                  {...{ dataSet: { today: isToday ? "true" : "false" } }}
                  accessibilityRole="button"
                  accessibilityLabel={change ? `${dayName}, ${clockText(change)}` : dayName}
                  onPress={() => props.onDay(day)}
                  style={({ pressed }) => [
                    styles.dayHeader,
                    {
                      width: colWidth,
                      borderLeftColor: c.border,
                      backgroundColor: pressed ? c.hover : "transparent",
                    },
                  ]}
                >
                  <Text style={[styles.weekday, { color: c.mutedForeground, fontFamily: sans }]}>
                    {weekday.toUpperCase()}
                  </Text>
                  <View
                    style={[
                      styles.dayNumber,
                      isToday ? { backgroundColor: c.primary, borderRadius: 999 } : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumberText,
                        { color: isToday ? c.primaryForeground : c.foreground, fontFamily: sans },
                      ]}
                    >
                      {day.d}
                    </Text>
                  </View>
                  {change ? (
                    <Text
                      testID={`cal-clock-change:${dayKey(day)}`}
                      {...{ dataSet: { direction: change.forward ? "forward" : "back" } }}
                      numberOfLines={1}
                      style={[
                        styles.clockMark,
                        { color: c.semWarning, backgroundColor: c.semWarningBg, fontFamily: sans },
                      ]}
                    >
                      {`${change.forward ? "↑" : "↓"} ${offsetLabel(change.after)}`}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </Animated.View>
        </View>
      </View>

      {allDay.length > 0 || (props.allDayCreatable && !readOnly) ? (
        <AllDayRow
          win={win}
          events={allDay}
          timeZone={timeZone}
          colWidth={colWidth}
          total={total}
          shift={shift}
          label={t("APP", "CAL_ALL_DAY")}
          onOpen={props.onOpen}
          onCreate={props.allDayCreatable && !readOnly ? props.onCreateAllDay : undefined}
        />
      ) : null}

      <View
        testID="cal-grid"
        style={styles.flex}
        onTouchStart={(e) => {
          touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, swipe: false };
        }}
        onMoveShouldSetResponderCapture={() => dragRef.current !== null}
        // A one-day grid does not scroll sideways: a sideways swipe on it steps the day.
        onMoveShouldSetResponder={(e) => {
          if (dragRef.current || scrolls) return false;
          const dx = e.nativeEvent.pageX - touch.current.x;
          const dy = e.nativeEvent.pageY - touch.current.y;
          return Math.abs(dx) > 12 && Math.abs(dx) > 2 * Math.abs(dy);
        }}
        onResponderGrant={(e) => {
          if (dragRef.current) {
            granted.current = true;
            follow(e.nativeEvent.pageX, e.nativeEvent.pageY);
          } else {
            touch.current.swipe = true;
          }
          // Blocks the native scroll views under the finger while the drag lasts.
          return true;
        }}
        onResponderMove={(e) => {
          if (dragRef.current) follow(e.nativeEvent.pageX, e.nativeEvent.pageY);
        }}
        onResponderRelease={(e) => {
          if (touch.current.swipe) {
            touch.current.swipe = false;
            const step = swipeStep(
              e.nativeEvent.pageX - touch.current.x,
              e.nativeEvent.pageY - touch.current.y,
            );
            if (step !== 0) props.onStep(step);
            return;
          }
          drop();
        }}
        onResponderTerminate={() => {
          touch.current.swipe = false;
          endDrag();
        }}
        onResponderTerminationRequest={() => false}
      >
        <ScrollView
          ref={vScroll}
          testID="cal-scroll"
          contentOffset={{ x: 0, y: opening }}
          scrollEnabled={drag === null}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.row, { height: 24 * hh }]}>
            <View style={{ width: GUTTER, height: 24 * hh }}>
              {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
                <Text
                  key={h}
                  testID="cal-hour-label"
                  style={[
                    styles.hourLabel,
                    { top: h * hh - 7, color: c.mutedForeground, fontFamily: sans },
                  ]}
                >
                  {hourLabel(h)}
                </Text>
              ))}
            </View>
            <Animated.ScrollView
              key={windowKey}
              ref={hScroll}
              testID="cal-columns-scroll"
              horizontal
              style={styles.flex}
              contentOffset={{ x: firstX, y: 0 }}
              scrollEnabled={drag === null && scrolls}
              snapToInterval={colWidth}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
                useNativeDriver: true,
              })}
            >
              <View style={{ width: total, height: 24 * hh }}>
                {/* Hour lines across every column. */}
                {Array.from({ length: 24 }, (_, h) => (
                  <View
                    // biome-ignore lint/suspicious/noArrayIndexKey: one line per hour
                    key={h}
                    pointerEvents="none"
                    style={[styles.hourLine, { top: h * hh, backgroundColor: c.border }]}
                  />
                ))}
                {win.days.map((day, i) => {
                  const dayEvents = eventsOnDay(timed, day, timeZone);
                  // From where they are drawn: on the night the clocks go back, an hour holds two.
                  const lanes = layoutDayLanes(dayEvents, day, timeZone);
                  const change = clockChangeOn(day, timeZone);
                  const from = startOfDay(day, timeZone);
                  const nowHere =
                    opts.show_now_line &&
                    now >= from &&
                    now < startOfDay(addDays(day, 1), timeZone);
                  return (
                    <View
                      key={dayKey(day)}
                      testID={`cal-day-column:${dayKey(day)}`}
                      style={[
                        styles.column,
                        { left: i * colWidth, width: colWidth, borderLeftColor: c.border },
                      ]}
                    >
                      {/* Outside the working windows (the host's, else business hours): shaded. */}
                      {shadedMinutes(props.host, day, timeZone, opts.business_hours).map(
                        ([from, to]) => (
                          <View
                            key={from}
                            testID={`cal-off-hours:${dayKey(day)}:${from}-${to}`}
                            pointerEvents="none"
                            style={[
                              styles.shade,
                              {
                                top: (from / 60) * hh,
                                height: ((to - from) / 60) * hh,
                                backgroundColor: c.muted,
                              },
                            ]}
                          />
                        ),
                      )}
                      {change ? (
                        <ClockChangeBand
                          day={day}
                          change={change}
                          hourHeight={hh}
                          width={colWidth}
                        />
                      ) : null}
                      <Pressable
                        testID={`cal-empty:${dayKey(day)}`}
                        accessibilityLabel={formatDay(day, intlLocale, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}
                        style={StyleSheet.absoluteFill}
                        onPress={(e) => onEmpty(day, e)}
                      />
                      {dayEvents.map((ev) => {
                        const lane = lanes.get(ev.id) ?? { lane: 0, lanes: 1 };
                        const segment = segmentOf(ev, day, timeZone);
                        return (
                          <EventBlock
                            key={ev.id}
                            ev={ev}
                            frame={{
                              ...blockFrame(verticalSpan(ev, day, timeZone), hh),
                              ...laneFrame(lane, colWidth),
                            }}
                            timeLabel={timeLabel(ev)}
                            startIso={isoInZone(ev.start, timeZone)}
                            readOnly={readOnly || !ev.editable}
                            segment={segment}
                            selected={selected === ev.id}
                            dragging={drag?.id === ev.id && preview !== null}
                            hint={readOnly || !ev.editable ? undefined : kt("CAL_DRAG_HINT")}
                            resizeLabels={[kt("CAL_RESIZE_START"), kt("CAL_RESIZE_END")]}
                            repeats={t("APP", "CAL_SERIES")}
                            onPress={() => {
                              setSelected(null);
                              props.onOpen(ev);
                            }}
                            onLongPress={(e) => lift(ev, "move", i, e)}
                            onPressOut={pressOut}
                            onHandle={(kind, e) => lift(ev, kind, i, e)}
                            onHandleOut={pressOut}
                          />
                        );
                      })}
                      {nowHere ? (
                        <View
                          testID="cal-now-line"
                          pointerEvents="none"
                          style={[
                            styles.nowLine,
                            {
                              top: (minuteOfDay(now, timeZone) / 60) * hh,
                              backgroundColor: c.semDanger,
                            },
                          ]}
                        >
                          <View style={[styles.nowDot, { backgroundColor: c.semDanger }]} />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </Animated.ScrollView>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

/**
 * The wall time a clock change touches, over its rows of a day column: going forward, hatched and
 * labelled as not existing ("2:00–3:00 does not exist"); going back, tinted and labelled with
 * both offsets ("2:00 UTC+2 / UTC+1"). Taps go through it to the empty time under it.
 */
function ClockChangeBand({
  day,
  change,
  hourHeight,
  width,
}: {
  day: CivilDay;
  change: ClockChange;
  hourHeight: number;
  width: number;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const span = clockChangeSpan(change);
  const from = wallTimeText(span.top, intlLocale);
  const to = wallTimeText(span.bottom, intlLocale);
  const height = ((span.bottom - span.top) / 60) * hourHeight;
  const text = change.forward
    ? t("APP", "CAL_CLOCK_SKIPPED", { from, to })
    : `${from} ${offsetLabel(change.before)} / ${offsetLabel(change.after)}`;
  return (
    <View
      testID={`${change.forward ? "cal-clock-skipped" : "cal-clock-repeated"}:${dayKey(day)}`}
      pointerEvents="none"
      accessibilityLabel={change.forward ? text : t("APP", "CAL_CLOCK_TWICE", { from, to })}
      style={[
        styles.clockBand,
        {
          top: (span.top / 60) * hourHeight,
          height,
          borderColor: c.semWarning,
          backgroundColor: change.forward ? "transparent" : c.semWarningBg,
        },
      ]}
    >
      {change.forward ? <Hatch color={c.semWarning} width={width} height={height} /> : null}
      <Text
        numberOfLines={2}
        style={[styles.clockBandText, { color: c.semWarning, fontFamily: sans }]}
      >
        {text}
      </Text>
    </View>
  );
}

interface EventBlockProps {
  ev: CalendarEvent;
  frame: { top: number; height: number; left: number; width: number };
  timeLabel: string;
  startIso: string;
  readOnly: boolean;
  /** An event across midnight: it began on an earlier day / it goes on past this one. */
  segment: { before: boolean; after: boolean };
  selected: boolean;
  dragging: boolean;
  hint: string | undefined;
  resizeLabels: [string, string];
  /** The repeat mark's name (`APP.CAL_SERIES`), added to an occurrence's label. */
  repeats: string;
  onPress: () => void;
  onLongPress: (e: GestureResponderEvent) => void;
  onPressOut: () => void;
  onHandle: (kind: DragKind, e: GestureResponderEvent) => void;
  onHandleOut: () => void;
}

/**
 * One timed event's segment: title and time; the selected one shows a handle at each end of the
 * event (the start's on its first segment, the end's on its last).
 */
function EventBlock({
  ev,
  frame,
  timeLabel,
  startIso,
  readOnly,
  segment,
  selected,
  dragging,
  hint,
  resizeLabels,
  repeats,
  onPress,
  onLongPress,
  onPressOut,
  onHandle,
  onHandleOut,
}: EventBlockProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const color = ev.color ?? c.primary;
  const short = frame.height < 36;
  const busy = ev.look === "busy";
  const handles = selected && !readOnly && !busy;
  const titleStyle = [
    styles.eventTitle,
    { color: c.foreground, fontFamily: sans },
    lookTitle(ev.look),
  ];
  const text = short ? (
    // One line: the title first, the time after it (it is the part a narrow column cuts).
    <Text testID="cal-event-title" numberOfLines={1} style={titleStyle}>
      {ev.title}{" "}
      <Text
        testID="cal-event-time"
        style={[
          styles.eventTime,
          { color: c.mutedForeground, fontWeight: "400", textDecorationLine: "none" },
        ]}
      >
        {timeLabel}
      </Text>
    </Text>
  ) : (
    <View>
      <Text testID="cal-event-title" numberOfLines={2} style={titleStyle}>
        {ev.title}
      </Text>
      <Text
        testID="cal-event-time"
        numberOfLines={1}
        style={[styles.eventTime, { color: c.mutedForeground, fontFamily: sans }]}
      >
        {timeLabel}
      </Text>
    </View>
  );
  const fill = busy ? (
    <Hatch color={color} width={frame.width} height={frame.height} />
  ) : (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: color, opacity: lookTint(ev.look, TINT) },
      ]}
    />
  );
  const bodyStyle = [
    styles.eventBody,
    {
      backgroundColor: c.surface,
      borderLeftColor: color,
      borderRadius: theme.radius,
      ...(segment.before ? { borderTopLeftRadius: 0, borderTopRightRadius: 0 } : null),
      ...(segment.after ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : null),
      borderColor: selected ? color : c.surface,
      elevation: dragging ? 6 : selected ? 3 : 0,
      opacity: dragging ? 0.92 : 1,
    },
    lookBorder(ev.look, color),
  ];
  // An occurrence of a series: a repeat mark in the top corner, clear of the title.
  const mark = <SeriesMark ev={ev} color={c.mutedForeground} size={10} style={styles.seriesMark} />;
  // What a test reads, as the web's data attributes.
  const dataSet = {
    start: startIso,
    color: ev.color ?? "",
    look: ev.look,
    series: ev.series ? "true" : "false",
    continuesBefore: segment.before ? "true" : "false",
    continuesAfter: segment.after ? "true" : "false",
  };
  if (busy) {
    // A busy block is not a control: no detail to open, nothing to drag.
    return (
      <View
        testID={`cal-event-frame:${ev.id}`}
        style={[
          styles.event,
          { top: frame.top, height: frame.height, left: frame.left, width: frame.width },
        ]}
      >
        <View
          testID={`cal-event:${ev.id}`}
          accessible
          accessibilityLabel={seriesLabel(`${ev.title}, ${timeLabel}`, ev, repeats)}
          {...{ dataSet }}
          style={bodyStyle}
        >
          {fill}
          {text}
          {mark}
        </View>
      </View>
    );
  }
  return (
    <View
      testID={`cal-event-frame:${ev.id}`}
      style={[
        styles.event,
        {
          top: frame.top,
          height: frame.height,
          left: frame.left,
          width: frame.width,
          zIndex: selected || dragging ? 3 : 1,
        },
      ]}
    >
      <Pressable
        testID={`cal-event:${ev.id}`}
        accessibilityRole="button"
        accessibilityLabel={seriesLabel(`${ev.title}, ${timeLabel}`, ev, repeats)}
        {...(hint ? { accessibilityHint: hint } : {})}
        accessibilityState={{ selected }}
        delayLongPress={350}
        onPress={onPress}
        onLongPress={readOnly ? undefined : onLongPress}
        onPressOut={onPressOut}
        {...{ dataSet }}
        style={bodyStyle}
      >
        {fill}
        {text}
        {mark}
      </Pressable>
      {handles
        ? (["resize-start", "resize-end"] as const).map((kind, i) =>
            (kind === "resize-start" ? segment.before : segment.after) ? null : (
              <View
                key={kind}
                testID={`cal-${kind}`}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={resizeLabels[i]}
                hitSlop={{ top: HANDLE_SLOP, bottom: HANDLE_SLOP, left: 4, right: 4 }}
                onStartShouldSetResponder={() => true}
                onResponderGrant={(e) => {
                  onHandle(kind, e);
                  return true;
                }}
                onResponderRelease={onHandleOut}
                onResponderTerminationRequest={() => true}
                style={[
                  styles.handle,
                  kind === "resize-start" ? { top: -HANDLE / 2 } : { bottom: -HANDLE / 2 },
                ]}
              >
                <View
                  style={[styles.handleDot, { backgroundColor: c.surface, borderColor: color }]}
                />
              </View>
            ),
          )
        : null}
    </View>
  );
}

/**
 * All-day events (a day or longer, or flagged all-day), as bars across the day columns they
 * cover; with `onCreate`, a tap on an empty day adds an all-day event there.
 */
function AllDayRow({
  win,
  events,
  timeZone,
  colWidth,
  total,
  shift,
  label,
  onOpen,
  onCreate,
}: {
  win: CalendarWindow;
  events: CalendarEvent[];
  timeZone: string;
  colWidth: number;
  total: number;
  shift: ReturnType<typeof Animated.multiply>;
  label: string;
  onOpen: (ev: CalendarEvent) => void;
  onCreate?: (day: CivilDay) => void;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  // Greedy rows: a bar takes the first row where it does not overlap.
  const placed = allDayBars(events, win, timeZone);
  const rowCount = placed.reduce((m, p) => Math.max(m, p.r + 1), 0);
  const BAR = 22;
  return (
    <View
      testID="cal-all-day"
      style={[styles.strip, { borderBottomColor: c.border, backgroundColor: c.surface }]}
    >
      <Text
        style={[styles.allDayLabel, { width: GUTTER, color: c.mutedForeground, fontFamily: sans }]}
      >
        {label}
      </Text>
      <View style={[styles.clip, { height: Math.max(rowCount, onCreate ? 1 : 0) * (BAR + 2) + 6 }]}>
        <Animated.View style={{ width: total, height: "100%", transform: [{ translateX: shift }] }}>
          {onCreate
            ? win.days.map((day, i) => (
                <Pressable
                  key={dayKey(day)}
                  testID={`cal-all-day-cell:${dayKey(day)}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${kt("CAL_NEW")}, ${formatDay(day, intlLocale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}`}
                  onPress={() => onCreate(day)}
                  style={[styles.allDayCell, { left: i * colWidth, width: colWidth }]}
                />
              ))
            : null}
          {placed.map(({ ev, a, b, r }) => {
            const color = ev.color ?? c.primary;
            const width = (b - a + 1) * colWidth - 4;
            const style = [
              styles.allDayBar,
              {
                top: 3 + r * (BAR + 2),
                left: a * colWidth + 2,
                width,
                height: BAR,
                borderLeftColor: color,
                backgroundColor: c.surface,
                borderRadius: theme.radius * 0.75,
              },
              lookBorder(ev.look, color),
            ];
            const body = (
              <>
                {ev.look === "busy" ? (
                  <Hatch color={color} width={width} height={BAR} />
                ) : (
                  <View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      { backgroundColor: color, opacity: lookTint(ev.look, 0.2) },
                    ]}
                  />
                )}
                <SeriesMark ev={ev} color={c.mutedForeground} size={10} />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.allDayText,
                    { color: c.foreground, fontFamily: sans },
                    lookTitle(ev.look),
                  ]}
                >
                  {ev.title}
                </Text>
              </>
            );
            // A busy bar opens nothing.
            return ev.look === "busy" ? (
              <View
                key={ev.id}
                testID={`cal-all-day-event:${ev.id}`}
                accessible
                accessibilityLabel={seriesLabel(ev.title, ev, t("APP", "CAL_SERIES"))}
                style={style}
              >
                {body}
              </View>
            ) : (
              <Pressable
                key={ev.id}
                testID={`cal-all-day-event:${ev.id}`}
                accessibilityRole="button"
                accessibilityLabel={seriesLabel(ev.title, ev, t("APP", "CAL_SERIES"))}
                onPress={() => onOpen(ev)}
                style={style}
              >
                {body}
              </Pressable>
            );
          })}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  row: { flexDirection: "row" },
  strip: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  clip: { flex: 1, overflow: "hidden" },
  dayHeader: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 2,
    minHeight: 48,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  weekday: { fontSize: 11, fontWeight: "500" },
  dayNumber: { minWidth: 26, height: 26, alignItems: "center", justifyContent: "center" },
  dayNumberText: { fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  hourLabel: {
    position: "absolute",
    right: 6,
    fontSize: 10.5,
    fontVariant: ["tabular-nums"],
  },
  hourLine: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth },
  clockMark: {
    fontSize: 9.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    paddingHorizontal: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  clockBand: {
    position: "absolute",
    left: 0,
    right: 0,
    overflow: "hidden",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
    opacity: 0.85,
  },
  clockBandText: {
    fontSize: 9.5,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  column: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  shade: { position: "absolute", left: 0, right: 0, opacity: 0.55 },
  event: { position: "absolute" },
  eventBody: {
    flex: 1,
    overflow: "hidden",
    borderLeftWidth: 3,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  eventTitle: { fontSize: 11.5, fontWeight: "600", flexShrink: 1 },
  seriesMark: { position: "absolute", top: 3, right: 3 },
  eventTime: { fontSize: 10.5, fontVariant: ["tabular-nums"] },
  handle: {
    position: "absolute",
    left: 0,
    right: 0,
    height: HANDLE,
    alignItems: "center",
    justifyContent: "center",
  },
  handleDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  nowLine: { position: "absolute", left: 0, right: 0, height: 2, zIndex: 5 },
  nowDot: { position: "absolute", top: -3, left: -4, width: 8, height: 8, borderRadius: 4 },
  allDayLabel: {
    fontSize: 10,
    textAlign: "right",
    paddingRight: 6,
    paddingTop: 6,
  },
  allDayBar: {
    position: "absolute",
    borderLeftWidth: 3,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 5,
  },
  allDayText: { fontSize: 11, fontWeight: "500", flexShrink: 1 },
  allDayCell: { position: "absolute", top: 0, bottom: 0 },
});
