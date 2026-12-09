// The `agenda` preset on a phone: the window's days (`agenda_days` from the anchor) as one list,
// a header per day and its events as the month's agenda rows (`AgendaRow`), all-day first, then by
// start (headless' `agendaDays`). A day without events is left out; an empty window says so. A row
// opens the detail sheet; nothing is dragged and nothing is created here.
import type { CalendarOptions, DescribeResponse } from "@jsudc/core";
import {
  agendaDays,
  type CalendarEvent,
  type CalendarWindow,
  type CivilDay,
  dayKey,
  formatDay,
  isAllDay,
  sameDay,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { AgendaRow } from "./MonthView.js";

export interface AgendaListProps {
  describe: Pick<DescribeResponse, "schema" | "view">;
  win: CalendarWindow;
  events: CalendarEvent[];
  opts: CalendarOptions;
  timeZone: string;
  today: CivilDay;
  /** Say nothing of an empty window: it is still being fetched, or the filter's empty state says so. */
  hideEmpty: boolean;
  onOpen: (ev: CalendarEvent) => void;
}

/**
 * The `agenda` preset.
 */
export function AgendaList({
  describe,
  win,
  events,
  opts,
  timeZone,
  today,
  hideEmpty,
  onOpen,
}: AgendaListProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const days = agendaDays(events, win.days, timeZone);

  return (
    <ScrollView testID="cal-agenda-list" style={styles.root}>
      {days.length === 0 ? (
        hideEmpty ? null : (
          <Text
            testID="cal-agenda-list-empty"
            style={[styles.empty, { color: c.mutedForeground, fontFamily: sans }]}
          >
            {t("APP", "CAL_AGENDA_EMPTY")}
          </Text>
        )
      ) : (
        days.map(({ day, events: list }) => {
          const key = dayKey(day);
          const isToday = sameDay(day, today);
          return (
            <View key={key} testID={`cal-agenda-list-day:${key}`}>
              <View
                style={[styles.head, { borderBottomColor: c.border, backgroundColor: c.muted }]}
              >
                <Text
                  testID={`cal-agenda-list-head:${key}`}
                  accessibilityRole="header"
                  style={[
                    styles.headText,
                    { color: isToday ? c.primary : c.mutedForeground, fontFamily: sans },
                  ]}
                >
                  {formatDay(day, intlLocale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  }).toUpperCase()}
                </Text>
              </View>
              {list.map((ev) => (
                <AgendaRow
                  key={ev.id}
                  ev={ev}
                  describe={describe}
                  opts={opts}
                  timeZone={timeZone}
                  allDay={isAllDay(ev, timeZone)}
                  onOpen={onOpen}
                />
              ))}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headText: { fontSize: 12, fontWeight: "600", letterSpacing: 0.4 },
  empty: { padding: 24, textAlign: "center" },
});
