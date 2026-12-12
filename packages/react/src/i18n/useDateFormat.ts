// The app's date patterns as ready formatters: what a component that shows a date value
// (a kanban card's due date, a source's mtime) calls, so it cannot forget the provider's
// `dateFormat` / `dateTimeFormat`. Web only: the i18n entry stays free of the formatters, and a
// native component passes `useDatePatterns()` to the headless formatters itself.
import type { DatetimeOffset } from "@jsudc/core";
import { useMemo } from "react";
import { formatDate, formatDateTime } from "../table/format.js";
import { useTimezone } from "../time/timezone.js";
import { type I18nDatePatterns, useI18n } from "./i18n.js";

export interface DateFormat {
  /** A `date` value (a civil day; never moved): the app's `dateFormat`, else `Intl`'s medium date. */
  date: (value: unknown) => string;
  /**
   * A `datetime` value on `timeZone`'s clock (default: the display zone): the app's
   * `dateTimeFormat`, else `Intl`'s medium date and short time; `offset` as a column's
   * `datetime_offset`.
   */
  dateTime: (value: unknown, timeZone?: string, offset?: DatetimeOffset) => string;
  /** The patterns themselves, for `displayText`. */
  patterns: I18nDatePatterns;
}

/** The provider's date patterns as formatters, in its `Intl` locale and the display zone. */
export function useDateFormat(): DateFormat {
  const { intlLocale, datePatterns } = useI18n();
  const { timeZone: displayZone } = useTimezone();
  return useMemo(
    () => ({
      date: (value) => formatDate(value, intlLocale, datePatterns.date),
      dateTime: (value, timeZone = displayZone, offset = "ambiguous") =>
        formatDateTime(value, intlLocale, timeZone, offset, datePatterns.dateTime),
      patterns: datePatterns,
    }),
    [intlLocale, datePatterns, displayZone],
  );
}
