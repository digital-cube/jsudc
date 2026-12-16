// The default kit's month grid (L10): one or two months with their navigation, single or range,
// controlled, inline — no trigger, no popover. `DatePicker` and `DateRangePicker` draw it in their
// popover; a host draws it wherever it likes. The grid's arithmetic is the headless model in
// `datepicker/model.ts`; this file is the markup, the focus and the keys.
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import {
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import {
  addMonthsTo,
  canShowMonth,
  clampDay,
  dayLabel,
  inMonth,
  isOutOfBounds,
  isoDay,
  localeWeekStart,
  monthLabel,
  monthOf,
  monthWeeks,
  moveDay,
  parseIsoDay,
  pickRange,
  type RangeMark,
  rangeMark,
  type Weekday,
  weekdayNames,
  type YearMonth,
} from "../../datepicker/model.js";
import { makeT, useI18nOptional } from "../../i18n/i18n.js";
import { cn } from "../../lib/utils.js";
import { useUdcClock } from "../../time/clock.js";
import { useTimezone } from "../../time/timezone.js";
import { type CivilDay, dayOf } from "../../time/zoned.js";
import { UiKitContext } from "../../ui-kit/kitContext.js";
import type {
  UiButtonProps,
  UiCalendarProps,
  UiPopoverContentProps,
  UiPopoverProps,
  UiTriggerProps,
} from "../../ui-kit/types.js";
import { Button } from "./button.js";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.js";

// ---------- What the calendar and the pickers read around them ----------

export interface PickerParts {
  Popover: ComponentType<UiPopoverProps>;
  PopoverTrigger: ComponentType<UiTriggerProps>;
  PopoverContent: ComponentType<UiPopoverContentProps>;
  Button: ComponentType<UiButtonProps>;
}

const OWN_PARTS: PickerParts = { Popover, PopoverTrigger, PopoverContent, Button };

/** The host kit's popover and button where there is a `UdcUiProvider`, else the default ones. */
export function usePickerParts(): PickerParts {
  return useContext(UiKitContext) ?? OWN_PARTS;
}

const enT = makeT("en");

/** Strings and the `Intl` tag: the i18n provider's, or English without one. */
export function usePickerI18n() {
  const i18n = useI18nOptional();
  return { t: i18n?.t ?? enT, intlLocale: i18n?.intlLocale ?? "en-US" };
}

/** Today in the display zone, on the host's clock: the day the calendar renderer marks too. */
function useToday(): CivilDay {
  const now = useUdcClock();
  return dayOf(now(), useTimezone().timeZone);
}

const monthKey = (ym: YearMonth) => `${ym.y}-${String(ym.m).padStart(2, "0")}`;

/** `YYYY-MM` → the month, or `null` for anything else. */
function parseMonth(raw: string | undefined): YearMonth | null {
  const m = raw ? /^(\d{4})-(\d{2})$/.exec(raw) : null;
  if (!m) return null;
  const ym = { y: Number(m[1]), m: Number(m[2]) };
  return ym.m >= 1 && ym.m <= 12 ? ym : null;
}

const ord = (ym: YearMonth) => ym.y * 12 + ym.m;

// ---------- One month ----------

interface GridDay {
  iso: string;
  selected: boolean;
  range: RangeMark | null;
}

interface MonthProps {
  ym: YearMonth;
  focus: CivilDay;
  startsOn: Weekday;
  today: CivilDay;
  intlLocale: string;
  t: (section: string, term: string, vars?: Record<string, string>) => string;
  mark: (iso: string) => GridDay;
  isDisabled: (day: CivilDay) => boolean;
  /** Whether this month holds the roving tab stop. */
  holdsFocus: boolean;
  onPick: (day: CivilDay) => void;
  /** A day took the DOM focus (a click): it becomes the grid's focused day. */
  onFocusDay: (day: CivilDay) => void;
  onKey: (e: KeyboardEvent) => void;
  onHover?: ((iso: string | null) => void) | undefined;
  /** The navigation buttons this month's caption carries at its start / end. */
  before?: ReactNode;
  after?: ReactNode;
}

/** One month: its caption (a live heading) and a `role="grid"` of labelled days. */
function Month({
  ym,
  focus,
  startsOn,
  today,
  intlLocale,
  t,
  mark,
  isDisabled,
  holdsFocus,
  onPick,
  onFocusDay,
  onKey,
  onHover,
  before,
  after,
}: MonthProps) {
  const headingId = useId();
  const weeks = monthWeeks(ym, startsOn, true);
  const names = weekdayNames(startsOn, intlLocale);
  const focusIso = isoDay(focus);
  return (
    <div className="udc:flex udc:flex-col udc:gap-2" data-month={monthKey(ym)}>
      <div className="udc:flex udc:h-8 udc:items-center udc:gap-0.5">
        {before}
        <h2
          id={headingId}
          aria-live="polite"
          className="udc:m-0 udc:flex-1 udc:text-center udc:text-[13px] udc:font-medium udc:capitalize"
        >
          {monthLabel(ym, intlLocale)}
        </h2>
        {after}
      </div>
      <table
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a table with role="grid" is the APG date picker pattern.
        role="grid"
        aria-labelledby={headingId}
        className="udc:border-collapse"
        onKeyDown={onKey}
        onMouseLeave={onHover ? () => onHover(null) : undefined}
      >
        <thead>
          <tr>
            {names.map((n) => (
              <th
                key={n.weekday}
                scope="col"
                abbr={n.long}
                className="udc:size-8 udc:p-0 udc:text-[11px] udc:font-normal udc:text-muted-foreground"
              >
                <span aria-hidden>{n.short.slice(0, 2)}</span>
                <span className="udc:sr-only">{n.long}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={isoDay(week[0] as CivilDay)}>
              {week.map((day) => {
                const outside = !inMonth(day, ym);
                const marked = mark(isoDay(day));
                const iso = marked.iso;
                // A range shades the days of the month only: next to a second month, the days
                // around it would be shaded twice.
                const range = outside ? null : marked.range;
                const selected = outside && marked.range ? false : marked.selected;
                const disabled = isDisabled(day);
                const isToday = iso === isoDay(today);
                const tabbable = holdsFocus && iso === focusIso;
                let label = dayLabel(day, intlLocale);
                if (isToday) label = t("APP", "DATE_TODAY", { date: label });
                if (selected) label = t("APP", "DATE_SELECTED", { date: label });
                const edge = !!range && (range.start || range.end);
                // The filled day: the selected one, or a range's first and last.
                const filled = range ? edge : selected;
                return (
                  // biome-ignore lint/a11y/useFocusableInteractive: the day's button inside takes the focus (roving tabindex).
                  <td
                    key={iso}
                    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the grid's cells (APG date picker).
                    role="gridcell"
                    aria-selected={selected}
                    className={cn(
                      "udc:p-0",
                      range?.middle && "udc:bg-selected",
                      range?.start && !range.end && "udc:rounded-l-md udc:bg-selected",
                      range?.end && !range.start && "udc:rounded-r-md udc:bg-selected",
                    )}
                  >
                    <button
                      type="button"
                      tabIndex={tabbable ? 0 : -1}
                      data-date={iso}
                      data-today={isToday || undefined}
                      data-selected={selected || undefined}
                      data-outside={outside || undefined}
                      data-range-start={range?.start || undefined}
                      data-range-end={range?.end || undefined}
                      data-range-middle={range?.middle || undefined}
                      aria-label={label}
                      aria-disabled={disabled || undefined}
                      onClick={() => {
                        if (!disabled) onPick(day);
                      }}
                      // A day that cannot be picked does not take the focus from the grid's day.
                      onMouseDown={disabled ? (e) => e.preventDefault() : undefined}
                      onFocus={() => {
                        if (iso !== focusIso) onFocusDay(day);
                      }}
                      onMouseEnter={onHover ? () => onHover(iso) : undefined}
                      className={cn(
                        "udc:flex udc:size-8 udc:items-center udc:justify-center udc:rounded-md udc:text-[13px] udc:tabular-nums udc:transition-colors",
                        "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
                        outside ? "udc:text-muted-foreground" : "udc:text-foreground",
                        !filled && "udc:hover:bg-hover",
                        isToday &&
                          !filled &&
                          "udc:font-semibold udc:ring-1 udc:ring-inset udc:ring-border-strong",
                        filled &&
                          "udc:bg-primary udc:font-medium udc:text-primary-foreground udc:hover:bg-primary/90",
                        disabled && "udc:cursor-default udc:opacity-50 udc:hover:bg-transparent",
                      )}
                    >
                      {day.d}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NavButton({
  label,
  testId,
  disabled,
  onClick,
  children,
}: {
  label: string;
  testId: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const { Button: KitButton } = usePickerParts();
  return (
    <KitButton
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </KitButton>
  );
}

// ---------- Calendar ----------

/**
 * The month grid inline (L10): one or two months with their navigation, a day (`mode="single"`)
 * or a span (`mode="range"`), controlled. Arrows move by a day / a week, PageUp / PageDown by a
 * month (Shift: a year), Home / End to the week's ends, Enter / Space pick. Today is ringed from
 * the host's clock (`UdcClockProvider`). No trigger and no popover: `DatePicker` and
 * `DateRangePicker` draw it in theirs, a host in its own or on a page.
 */
export function Calendar(props: UiCalendarProps) {
  const { months = 1, weekStartsOn, min, max, isDayDisabled, footer, autoFocus } = props;
  const { t, intlLocale } = usePickerI18n();
  const today = useToday();
  const startsOn = weekStartsOn ?? localeWeekStart(intlLocale);
  const range = props.mode === "range" ? props.value : null;
  const anchor = props.mode === "range" ? (props.value?.from ?? null) : props.value;
  const [focus, setFocus] = useState<CivilDay>(() =>
    clampDay(parseIsoDay(anchor) ?? today, min, max),
  );
  const controlled = parseMonth(props.month);
  const [ownFirst, setOwnFirst] = useState<YearMonth>(() => controlled ?? monthOf(focus));
  const first = controlled ?? ownFirst;
  const last = addMonthsTo(first, months - 1);
  const [hover, setHover] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Move the DOM focus to the focused day after a render: on mount with `autoFocus` and on a
  // key, not on a click of the month buttons (they keep it).
  const focusDay = useRef(!!autoFocus);

  // The day holding the tab stop is on screen: a host stepping a controlled month moves it there.
  const onScreen = ord(monthOf(focus)) >= ord(first) && ord(monthOf(focus)) <= ord(last);
  const shownFocus = onScreen ? focus : clampDay({ ...first, d: Math.min(focus.d, 28) }, min, max);

  useEffect(() => {
    if (!focusDay.current) return;
    const selector = `button[data-date="${isoDay(shownFocus)}"]`;
    const el = rootRef.current?.querySelector<HTMLButtonElement>(selector);
    if (el) {
      focusDay.current = false;
      el.focus();
      return;
    }
    // The grid is not in the document yet (a portal mounting): try once more next frame.
    const id = requestAnimationFrame(() => {
      rootRef.current?.querySelector<HTMLButtonElement>(selector)?.focus();
      focusDay.current = false;
    });
    return () => cancelAnimationFrame(id);
  });

  const setFirst = (ym: YearMonth) => {
    if (!controlled) setOwnFirst(ym);
    if (ord(ym) !== ord(first)) props.onMonthChange?.(monthKey(ym));
  };

  /** Show `day`'s month (keeping a two-month view still when it is already on screen). */
  const reveal = (day: CivilDay) => {
    const ym = monthOf(day);
    if (ord(ym) < ord(first)) setFirst(ym);
    else if (ord(ym) > ord(last)) setFirst(addMonthsTo(ym, -(months - 1)));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      // The day's own click picks it; an editor around the calendar must not see the key.
      e.stopPropagation();
      return;
    }
    const next = moveDay(shownFocus, e, startsOn, min, max);
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    setFocus(next);
    reveal(next);
    focusDay.current = true;
  };

  /** Step the shown months by `n`, keeping the focused day's date where it can. */
  const step = (n: number) => {
    const ym = addMonthsTo(first, n);
    setFirst(ym);
    const f = clampDay({ ...ym, d: Math.min(shownFocus.d, 28) }, min, max);
    setFocus(inMonth(shownFocus, ym) ? shownFocus : f);
  };

  const navButton = (n: number, term: string, icon: ReactNode, testId: string) => {
    const target = addMonthsTo(first, n < 0 ? n : n + months - 1);
    return (
      <NavButton
        label={t("APP", term)}
        testId={testId}
        disabled={!canShowMonth(target, min, max)}
        onClick={() => step(n)}
      >
        {icon}
      </NavButton>
    );
  };
  const before = (
    <>
      {navButton(-12, "DATE_PREV_YEAR", <ChevronsLeft />, "date-prev-year")}
      {navButton(-1, "DATE_PREV_MONTH", <ChevronLeft />, "date-prev-month")}
    </>
  );
  const after = (
    <>
      {navButton(1, "DATE_NEXT_MONTH", <ChevronRight />, "date-next-month")}
      {navButton(12, "DATE_NEXT_YEAR", <ChevronsRight />, "date-next-year")}
    </>
  );

  // While only `from` is picked, the day under the pointer (else the focused one) previews `to`.
  const preview =
    range?.from && !range.to && props.mode === "range" ? (hover ?? isoDay(shownFocus)) : null;
  const single = props.mode === "single" && parseIsoDay(props.value) ? props.value : null;
  const mark = (d: string): GridDay => {
    if (props.mode === "single") return { iso: d, selected: d === single, range: null };
    const r = rangeMark(d, range, preview);
    return { iso: d, selected: r.start || r.end || r.middle, range: r };
  };
  const isDisabled = (day: CivilDay) =>
    isOutOfBounds(day, min, max) || !!isDayDisabled?.(isoDay(day));

  const pick = (day: CivilDay) => {
    setFocus(day);
    if (props.mode === "single") props.onChange(isoDay(day));
    else props.onChange(pickRange(props.value, isoDay(day)).range);
  };

  const common = {
    focus: shownFocus,
    startsOn,
    today,
    intlLocale,
    t,
    mark,
    isDisabled,
    onPick: pick,
    onFocusDay: setFocus,
    onKey,
    onHover: props.mode === "range" ? setHover : undefined,
  };
  const second = addMonthsTo(first, 1);
  const focusInSecond = months === 2 && inMonth(shownFocus, second);
  const label = props["aria-label"];
  return (
    <div
      ref={rootRef}
      // A named group only where the host names it: inside a picker the dialog names it.
      {...(label ? { role: "group", "aria-label": label } : {})}
      data-calendar={props.mode}
      data-months={months}
      data-testid={props["data-testid"]}
      className={cn("udc:inline-flex udc:flex-col", props.className)}
    >
      {months === 2 ? (
        <div className="udc:flex udc:flex-col udc:gap-4 udc:sm:flex-row">
          <Month {...common} ym={first} holdsFocus={!focusInSecond} before={before} />
          <Month {...common} ym={second} holdsFocus={focusInSecond} after={after} />
        </div>
      ) : (
        <Month {...common} ym={first} holdsFocus before={before} after={after} />
      )}
      {footer != null ? (
        <div
          data-calendar-footer=""
          className="udc:mt-3 udc:flex udc:items-center udc:justify-end udc:gap-2 udc:border-t udc:border-border udc:pt-3"
        >
          {footer}
        </div>
      ) : null}
    </div>
  );
}
