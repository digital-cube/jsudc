// The month on a phone (spec 2026-11-30 §5.4): the weeks the month touches, a dot per event in its
// colour (up to three, then the count; `month_max_chips_per_day` governs the web's chips and is
// listed as `differs`), and under the grid the selected day's agenda. A tap on a day selects it;
// a second tap opens that day's time grid. A sideways swipe on the grid steps the month.
import type { CalendarOptions, DescribeResponse } from "@jsudc/core";
import {
  type CalendarEvent,
  type CalendarWindow,
  type CivilDay,
  dayKey,
  displayText,
  formatDay,
  formatTime,
  monthCellEvents,
  renderKind,
  sameDay,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { Hatch, lookDot, lookTitle, SeriesMark, seriesLabel } from "./look.js";
import { monthMarks } from "./model.js";
import { useSwipe } from "./swipe.js";

/** A cell's height, dp: the day number and a row of dots, at least a touch target. */
const CELL_HEIGHT = 48;

export interface MonthViewProps {
  describe: Pick<DescribeResponse, "schema" | "view">;
  win: CalendarWindow;
  events: CalendarEvent[];
  opts: CalendarOptions;
  timeZone: string;
  today: CivilDay;
  onOpen: (ev: CalendarEvent) => void;
  onDay: (day: CivilDay) => void;
  onStep: (dir: 1 | -1) => void;
}

/**
 * The `month` preset.
 */
export function MonthView({
  describe,
  win,
  events,
  opts,
  timeZone,
  today,
  onOpen,
  onDay,
  onStep,
}: MonthViewProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { intlLocale } = useI18n();
  const kt = useKitT();
  const swipe = useSwipe(onStep);
  const [selected, setSelected] = useState<CivilDay>(win.anchor);
  // Another month (or Today): its anchor is selected.
  const anchorKey = dayKey(win.anchor);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the anchor's key is the dependency
  useEffect(() => setSelected(win.anchor), [anchorKey]);

  const weeks: CivilDay[][] = [];
  for (let i = 0; i < win.days.length; i += 7) weeks.push(win.days.slice(i, i + 7));
  // An all-day event with dates (`all_day_field`) is on every day it covers, first.
  const agenda = monthCellEvents(events, selected, timeZone);

  return (
    <View testID="cal-month" style={styles.root}>
      <View {...swipe.panHandlers}>
        <View style={[styles.week, { borderBottomColor: c.border }]}>
          {(weeks[0] ?? []).map((d) => (
            <Text
              key={dayKey(d)}
              style={[styles.weekday, { color: c.mutedForeground, fontFamily: sans }]}
            >
              {formatDay(d, intlLocale, { weekday: "narrow" })}
            </Text>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={dayKey(week[0] ?? win.anchor)} style={styles.week}>
            {week.map((day) => {
              const key = dayKey(day);
              const list = monthCellEvents(events, day, timeZone);
              const marks = monthMarks(list);
              const outside = day.m !== win.anchor.m;
              const isToday = sameDay(day, today);
              const isSelected = sameDay(day, selected);
              const name = formatDay(day, intlLocale, {
                weekday: "long",
                day: "numeric",
                month: "long",
              });
              return (
                <Pressable
                  key={key}
                  testID={`cal-month-day:${key}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${list.length}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => (isSelected ? onDay(day) : setSelected(day))}
                  style={({ pressed }) => [
                    styles.cell,
                    { backgroundColor: pressed ? c.hover : "transparent" },
                  ]}
                >
                  <View
                    style={[
                      styles.number,
                      isSelected
                        ? { backgroundColor: isToday ? c.primary : c.foreground }
                        : isToday
                          ? { borderWidth: 1.5, borderColor: c.primary }
                          : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.numberText,
                        {
                          fontFamily: sans,
                          color: isSelected
                            ? isToday
                              ? c.primaryForeground
                              : c.background
                            : outside
                              ? c.mutedForeground
                              : isToday
                                ? c.primary
                                : c.foreground,
                        },
                      ]}
                    >
                      {day.d}
                    </Text>
                  </View>
                  <View testID={`cal-month-marks:${key}`} style={styles.marks}>
                    {marks.count !== null ? (
                      <Text
                        testID="cal-month-count"
                        style={[styles.count, { color: c.mutedForeground, fontFamily: sans }]}
                      >
                        {marks.count}
                      </Text>
                    ) : (
                      marks.dots.map((ev) => (
                        <View
                          key={ev.id}
                          testID="cal-month-dot"
                          {...{ dataSet: { look: ev.look, series: ev.series ? "true" : "false" } }}
                          style={[styles.dot, lookDot(ev.look, ev.color ?? c.primary)]}
                        />
                      ))
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View
        style={[
          styles.agendaHead,
          { borderTopColor: c.border, borderBottomColor: c.border, backgroundColor: c.muted },
        ]}
      >
        <Text
          testID="cal-agenda-day"
          accessibilityRole="header"
          style={[styles.agendaDay, { color: c.mutedForeground, fontFamily: sans }]}
        >
          {formatDay(selected, intlLocale, {
            weekday: "long",
            day: "numeric",
            month: "long",
          }).toUpperCase()}
        </Text>
      </View>
      <ScrollView testID="cal-agenda" style={styles.flex}>
        {agenda.length === 0 ? (
          <Text
            testID="cal-agenda-empty"
            style={[styles.empty, { color: c.mutedForeground, fontFamily: sans }]}
          >
            {kt("CAL_NO_EVENTS")}
          </Text>
        ) : (
          agenda.map((ev) => (
            <AgendaRow
              key={ev.id}
              ev={ev}
              describe={describe}
              opts={opts}
              timeZone={timeZone}
              allDay={!!ev.days}
              onOpen={onOpen}
            />
          ))
        )}
      </ScrollView>
    </View>
  );
}

/**
 * One event of a day: its times ("All day" with `allDay`), its colour, the title and the
 * detail's next fields. The month's agenda and the `agenda` preset's list draw it.
 */
export function AgendaRow({
  ev,
  describe,
  opts,
  timeZone,
  allDay = false,
  onOpen,
}: {
  ev: CalendarEvent;
  describe: Pick<DescribeResponse, "schema" | "view">;
  opts: CalendarOptions;
  timeZone: string;
  /** Shown as "All day" in place of its times. */
  allDay?: boolean;
  onOpen: (ev: CalendarEvent) => void;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, locale, intlLocale, datePatterns } = useI18n();
  const from = allDay ? t("APP", "CAL_ALL_DAY") : formatTime(ev.start, intlLocale, timeZone);
  const to = allDay ? "" : formatTime(ev.end, intlLocale, timeZone);
  const busy = ev.look === "busy";
  const color = ev.color ?? c.primary;
  const label = seriesLabel(
    to ? `${ev.title}, ${from} – ${to}` : `${ev.title}, ${from}`,
    ev,
    t("APP", "CAL_SERIES"),
  );
  // A busy row's stripes cover the row as it is laid out.
  const [size, setSize] = useState({ width: 0, height: 0 });
  // The second line: the detail's fields after the title, as the table draws them. A busy row
  // shows nothing of itself.
  const second = (busy ? [] : (opts.detail?.fields ?? []))
    .map((f) => f.field)
    .filter((f) => f !== opts.title_field && describe.schema.fields[f])
    .slice(0, 2)
    .map((field) => {
      const v = ev.row[field];
      if (v === null || v === undefined || v === "") return "";
      const column = describe.view.columns.find((x) => x.field === field) ?? { field };
      const def = describe.schema.fields[field];
      return displayText(
        v,
        column,
        renderKind(column, def),
        locale,
        intlLocale,
        timeZone,
        datePatterns,
      );
    })
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      <View style={styles.agendaTimes}>
        <Text style={[styles.agendaTime, { color: c.foreground, fontFamily: sans }]}>{from}</Text>
        {to ? (
          <Text style={[styles.agendaTime, { color: c.mutedForeground, fontFamily: sans }]}>
            {to}
          </Text>
        ) : null}
      </View>
      <View
        testID="cal-agenda-bar"
        style={[
          styles.agendaBar,
          ev.look === "tentative"
            ? { borderWidth: 1.5, borderStyle: "dashed", borderColor: color }
            : { backgroundColor: color, opacity: ev.look === "cancelled" ? 0.4 : 1 },
        ]}
      />
      <View style={styles.flex}>
        <View style={styles.agendaTitleRow}>
          <SeriesMark ev={ev} color={c.mutedForeground} />
          <Text
            testID="cal-agenda-title"
            numberOfLines={1}
            style={[
              styles.agendaTitle,
              { color: c.foreground, fontFamily: sans },
              lookTitle(ev.look),
            ]}
          >
            {ev.title}
          </Text>
        </View>
        {second ? (
          <Text
            numberOfLines={1}
            style={[styles.agendaSecond, { color: c.mutedForeground, fontFamily: sans }]}
          >
            {second}
          </Text>
        ) : null}
      </View>
    </>
  );
  // A busy row is not a control: no detail to open. Hatched, as its block.
  if (busy) {
    return (
      <View
        testID={`cal-agenda-event:${ev.id}`}
        accessible
        accessibilityLabel={label}
        {...{ dataSet: { look: ev.look, series: ev.series ? "true" : "false" } }}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width !== size.width || height !== size.height) setSize({ width, height });
        }}
        style={[styles.agendaRow, { borderBottomColor: c.border, backgroundColor: c.surface }]}
      >
        <Hatch color={color} width={size.width} height={size.height} opacity={0.1} />
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={`cal-agenda-event:${ev.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onOpen(ev)}
      {...{ dataSet: { look: ev.look, series: ev.series ? "true" : "false" } }}
      style={({ pressed }) => [
        styles.agendaRow,
        { borderBottomColor: c.border, backgroundColor: pressed ? c.hover : c.surface },
      ]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  week: { flexDirection: "row", borderBottomWidth: 0 },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontWeight: "500",
    paddingVertical: 6,
  },
  cell: { flex: 1, height: CELL_HEIGHT, alignItems: "center", paddingTop: 4, gap: 3 },
  number: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  numberText: { fontSize: 14, fontWeight: "500", fontVariant: ["tabular-nums"] },
  marks: { flexDirection: "row", gap: 3, height: 8, alignItems: "center" },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  count: { fontSize: 9.5, fontWeight: "600", lineHeight: 10, fontVariant: ["tabular-nums"] },
  agendaHead: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  agendaDay: { fontSize: 12, fontWeight: "600", letterSpacing: 0.4 },
  empty: { padding: 24, textAlign: "center" },
  agendaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  agendaTimes: { width: 64 },
  agendaTime: { fontSize: 13, fontVariant: ["tabular-nums"] },
  agendaBar: { width: 3, alignSelf: "stretch", borderRadius: 2 },
  agendaTitle: { fontSize: 15, fontWeight: "600", flexShrink: 1 },
  agendaTitleRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  agendaSecond: { fontSize: 13, marginTop: 1 },
});
