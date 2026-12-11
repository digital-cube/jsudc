// The default kit's date pickers (J7): an outline trigger and a month grid in a popover, built
// by hand on the kit's `Popover` (no calendar dependency). The grid's arithmetic is the headless
// model in `datepicker/model.ts`; this file is the markup, the focus and the keys.
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
} from "lucide-react";
import {
  type ComponentType,
  forwardRef,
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
  type DateRange,
  dayLabel,
  formatPickerDate,
  formatPickerRange,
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
  UiDatePickerBaseProps,
  UiDatePickerProps,
  UiDateRangePickerProps,
  UiPopoverContentProps,
  UiPopoverProps,
  UiTriggerProps,
} from "../../ui-kit/types.js";
import { Button } from "./button.js";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.js";

// ---------- What the picker reads around it ----------

interface Parts {
  Popover: ComponentType<UiPopoverProps>;
  PopoverTrigger: ComponentType<UiTriggerProps>;
  PopoverContent: ComponentType<UiPopoverContentProps>;
  Button: ComponentType<UiButtonProps>;
}

const OWN_PARTS: Parts = { Popover, PopoverTrigger, PopoverContent, Button };

/** The host kit's popover and button where there is a `UdcUiProvider`, else the default ones. */
function useParts(): Parts {
  return useContext(UiKitContext) ?? OWN_PARTS;
}

const enT = makeT("en");

/** Strings and the `Intl` tag: the i18n provider's, or English without one. */
function usePickerI18n() {
  const i18n = useI18nOptional();
  return { t: i18n?.t ?? enT, intlLocale: i18n?.intlLocale ?? "en-US" };
}

/**
 * The default pattern when no `format` is given: `undefined` is the locale's medium date.
 * J6 (an app-wide `dateFormat` on `UdcI18nProvider`) plugs in here: read it from the provider
 * once it exists, so every picker and editor follows it.
 */
function useDefaultFormat(format: string | undefined): string | undefined {
  return format;
}

/** Today in the display zone, on the host's clock: the day the calendar renderer marks too. */
function useToday(): CivilDay {
  const now = useUdcClock();
  return dayOf(now(), useTimezone().timeZone);
}

// ---------- The trigger ----------

const triggerClass = cn(
  "udc:inline-flex udc:h-full udc:w-full udc:min-w-0 udc:items-center udc:gap-2 udc:rounded-md udc:border udc:border-border-strong/80 udc:bg-surface udc:px-2.5 udc:text-left udc:text-[13px] udc:text-foreground udc:shadow-xs udc:transition-colors",
  "udc:hover:border-border-strong udc:hover:bg-hover",
  "udc:focus-visible:border-ring udc:focus-visible:outline-none udc:focus-visible:ring-3 udc:focus-visible:ring-ring/20",
  "udc:disabled:pointer-events-none udc:disabled:opacity-50",
);

interface TriggerProps {
  id?: string | undefined;
  /** Room on the right for the clear control. */
  clearRoom?: boolean;
  text: string;
  empty: boolean;
  label?: string | undefined;
  invalid?: boolean | undefined;
  disabled?: boolean | undefined;
  testId?: string | undefined;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onClick?: () => void;
}

/** The button the popover opens from; forwards its ref (the kit's trigger merges into it). */
const Trigger = forwardRef<HTMLButtonElement, TriggerProps>(function Trigger(
  { id, text, empty, label, invalid, disabled, testId, onKeyDown, clearRoom, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      id={id}
      type="button"
      aria-haspopup="dialog"
      aria-label={label ? `${label}, ${text}` : undefined}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      data-testid={testId}
      data-empty={empty || undefined}
      className={cn(triggerClass, clearRoom && "udc:pr-8")}
      onKeyDown={onKeyDown}
      {...rest}
    >
      <CalendarDays aria-hidden className="udc:size-4 udc:shrink-0 udc:text-muted-foreground" />
      <span
        className={cn(
          "udc:min-w-0 udc:flex-1 udc:truncate udc:tabular-nums",
          empty && "udc:text-muted-foreground",
        )}
      >
        {text}
      </span>
    </button>
  );
});

// ---------- The month grid ----------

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
  min?: string | null | undefined;
  max?: string | null | undefined;
  intlLocale: string;
  t: (section: string, term: string, vars?: Record<string, string>) => string;
  mark: (iso: string) => GridDay;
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
  min,
  max,
  intlLocale,
  t,
  mark,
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
    <div
      className="udc:flex udc:flex-col udc:gap-2"
      data-month={`${ym.y}-${String(ym.m).padStart(2, "0")}`}
    >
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
                const disabled = isOutOfBounds(day, min, max);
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
                      // A day out of bounds does not take the focus from the grid's day.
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

// ---------- What both pickers share: open state, focus, keys, navigation ----------

interface CoreArgs extends UiDatePickerBaseProps {
  /** The day the grid opens on (the value, else today). */
  anchor: string | null;
  /** How many months side by side. */
  months: 1 | 2;
}

function usePickerCore({
  anchor,
  months,
  defaultOpen,
  autoFocus,
  onOpenChange,
  weekStartsOn,
  min,
  max,
}: CoreArgs) {
  const { t, intlLocale } = usePickerI18n();
  const today = useToday();
  const startsOn = weekStartsOn ?? localeWeekStart(intlLocale);
  const initialFocus = () => clampDay(parseIsoDay(anchor) ?? today, min, max);
  const [open, setOpenState] = useState(!!defaultOpen);
  const [focus, setFocus] = useState<CivilDay>(initialFocus);
  const [first, setFirst] = useState<YearMonth>(() => monthOf(initialFocus()));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Move the DOM focus to the focused day after a render: on open and on a key, not on a click
  // of the month buttons (they keep it).
  const focusDay = useRef(!!defaultOpen);

  const setOpen = (next: boolean) => {
    if (next) {
      const f = initialFocus();
      setFocus(f);
      setFirst(monthOf(f));
      focusDay.current = true;
    }
    setOpenState(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (autoFocus && !defaultOpen) triggerRef.current?.focus();
  }, [autoFocus, defaultOpen]);

  useEffect(() => {
    if (!open || !focusDay.current) return;
    const el = panelRef.current?.querySelector<HTMLButtonElement>(
      `button[data-date="${isoDay(focus)}"]`,
    );
    if (el) {
      focusDay.current = false;
      el.focus();
      return;
    }
    // The panel is not in the document yet (a portal mounting): try once more next frame.
    const id = requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLButtonElement>(`button[data-date="${isoDay(focus)}"]`)
        ?.focus();
      focusDay.current = false;
    });
    return () => cancelAnimationFrame(id);
  });

  /** Close, and give the focus back to the trigger. */
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  /** Show `day`'s month (keeping a two-month view still when it is already on screen). */
  const reveal = (day: CivilDay) => {
    const ym = monthOf(day);
    const last = addMonthsTo(first, months - 1);
    const key = (x: YearMonth) => x.y * 12 + x.m;
    if (key(ym) < key(first)) setFirst(ym);
    else if (key(ym) > key(last)) setFirst(addMonthsTo(ym, -(months - 1)));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      // The day's own click picks it; an editor around the picker must not see the key.
      e.stopPropagation();
      return;
    }
    const next = moveDay(focus, e, startsOn, min, max);
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    setFocus(next);
    reveal(next);
    focusDay.current = true;
  };

  const onPanelKey = (e: KeyboardEvent) => {
    // Esc closes and returns the focus to the trigger; it still bubbles, so an inline editor
    // around the picker cancels on the same press.
    if (e.key === "Escape") close();
  };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(true);
    }
  };

  /** Step the shown months by `n`, keeping the focused day's date where it can. */
  const step = (n: number) => {
    const ym = addMonthsTo(first, n);
    setFirst(ym);
    const f = clampDay({ ...ym, d: Math.min(focus.d, 28) }, min, max);
    setFocus(inMonth(focus, ym) ? focus : f);
  };

  const navButton = (n: number, term: string, icon: ReactNode, testId: string) => {
    const target = addMonthsTo(first, n < 0 ? n : n + months - 1);
    const can = canShowMonth(target, min, max);
    return (
      <NavButton label={t("APP", term)} testId={testId} disabled={!can} onClick={() => step(n)}>
        {icon}
      </NavButton>
    );
  };

  const nav = {
    before: (
      <>
        {navButton(-12, "DATE_PREV_YEAR", <ChevronsLeft />, "date-prev-year")}
        {navButton(-1, "DATE_PREV_MONTH", <ChevronLeft />, "date-prev-month")}
      </>
    ),
    after: (
      <>
        {navButton(1, "DATE_NEXT_MONTH", <ChevronRight />, "date-next-month")}
        {navButton(12, "DATE_NEXT_YEAR", <ChevronsRight />, "date-next-year")}
      </>
    ),
  };

  return {
    t,
    intlLocale,
    today,
    startsOn,
    open,
    setOpen,
    close,
    focus,
    setFocus,
    first,
    triggerRef,
    panelRef,
    onKey,
    onPanelKey,
    onTriggerKey,
    nav,
  };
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
  const { Button: KitButton } = useParts();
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

/** The trigger, the clear control beside it, and the popover with `children` (the months). */
function PickerShell({
  core,
  props,
  text,
  empty,
  onClear,
  testIdBase,
  children,
}: {
  core: ReturnType<typeof usePickerCore>;
  props: UiDatePickerBaseProps;
  text: string;
  empty: boolean;
  onClear: () => void;
  testIdBase: string;
  children: ReactNode;
}) {
  const {
    Popover: KitPopover,
    PopoverTrigger: KitTrigger,
    PopoverContent: KitContent,
  } = useParts();
  const { t } = core;
  const testId = props["data-testid"];
  const clear = !!props.clearable && !empty && !props.disabled;
  return (
    <div
      className={cn(
        "udc:relative udc:inline-flex udc:h-8 udc:w-60 udc:max-w-full udc:min-w-0",
        props.className,
      )}
      data-date-picker={testIdBase}
    >
      <KitPopover open={core.open} onOpenChange={core.setOpen}>
        <KitTrigger asChild>
          <Trigger
            ref={core.triggerRef}
            id={props.id}
            text={text}
            empty={empty}
            label={props["aria-label"]}
            invalid={props["aria-invalid"]}
            disabled={props.disabled}
            testId={testId}
            onKeyDown={core.onTriggerKey}
            clearRoom={clear}
          />
        </KitTrigger>
        <KitContent
          align="start"
          aria-label={t("APP", "DATE_DIALOG")}
          data-testid={testId ? `${testId}-calendar` : `${testIdBase}-calendar`}
          className="udc:w-auto udc:p-3"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: Esc anywhere in the panel closes it. */}
          <div ref={core.panelRef} onKeyDown={core.onPanelKey}>
            {children}
          </div>
        </KitContent>
      </KitPopover>
      {clear ? (
        <button
          type="button"
          aria-label={t("APP", "DATE_CLEAR")}
          data-testid={testId ? `${testId}-clear` : `${testIdBase}-clear`}
          onClick={() => {
            onClear();
            core.triggerRef.current?.focus();
          }}
          className="udc:absolute udc:top-1/2 udc:right-1.5 udc:flex udc:size-5 udc:-translate-y-1/2 udc:items-center udc:justify-center udc:rounded-sm udc:text-muted-foreground udc:hover:bg-hover udc:hover:text-foreground udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:[&_svg]:size-3.5"
        >
          <X aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

// ---------- DatePicker ----------

/**
 * A date field: an outline trigger showing the value in `format` (else the locale's medium
 * date), and a month grid in a popover. The value is ISO `YYYY-MM-DD`, `null` when empty.
 * Arrows move by a day / a week, PageUp / PageDown by a month (Shift: a year), Home / End to the
 * week's ends, Enter / Space pick, Esc closes and gives the focus back to the trigger.
 */
export function DatePicker(props: UiDatePickerProps) {
  const { value, onChange, placeholder, format, min, max } = props;
  const core = usePickerCore({ ...props, anchor: value, months: 1 });
  const pattern = useDefaultFormat(format);
  const iso = parseIsoDay(value) ? value : null;
  const text = iso
    ? formatPickerDate(iso, core.intlLocale, pattern)
    : (placeholder ?? core.t("APP", "DATE_PICK"));
  const mark = (d: string): GridDay => ({ iso: d, selected: d === iso, range: null });
  return (
    <PickerShell
      core={core}
      props={props}
      text={text}
      empty={!iso}
      onClear={() => onChange(null)}
      testIdBase="date-picker"
    >
      <Month
        ym={core.first}
        focus={core.focus}
        startsOn={core.startsOn}
        today={core.today}
        min={min}
        max={max}
        intlLocale={core.intlLocale}
        t={core.t}
        mark={mark}
        holdsFocus
        onPick={(day) => {
          onChange(isoDay(day));
          core.close();
        }}
        onFocusDay={core.setFocus}
        onKey={core.onKey}
        before={core.nav.before}
        after={core.nav.after}
      />
    </PickerShell>
  );
}

// ---------- DateRangePicker ----------

/**
 * A span of dates over two months side by side: the first pick starts the range, the second
 * completes it and calls `onChange({ from, to })` (a pick before the start moves the start).
 * The span is shaded, and previewed from the day under the pointer or the focus.
 */
export function DateRangePicker(props: UiDateRangePickerProps) {
  const { value, onChange, placeholder, format, min, max } = props;
  const [draft, setDraft] = useState<DateRange | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const core = usePickerCore({
    ...props,
    anchor: value?.from ?? null,
    months: 2,
    onOpenChange: (open) => {
      // A half-picked range is dropped when the calendar closes.
      setDraft(null);
      setHover(null);
      props.onOpenChange?.(open);
    },
  });
  const pattern = useDefaultFormat(format);
  const shown = draft ?? value;
  const text = value?.from
    ? formatPickerRange(value, core.intlLocale, pattern)
    : (placeholder ?? core.t("APP", "DATE_PICK_RANGE"));
  const preview = draft && draft.to === null ? (hover ?? isoDay(core.focus)) : null;
  const mark = (d: string): GridDay => {
    const range = rangeMark(d, shown, preview);
    return { iso: d, selected: range.start || range.end || range.middle, range };
  };
  const second = addMonthsTo(core.first, 1);
  const pick = (day: CivilDay) => {
    const next = pickRange(draft ?? value, isoDay(day));
    if (next.done) {
      onChange(next.range);
      core.close();
    } else {
      setDraft(next.range);
      core.setFocus(day);
    }
  };
  const common = {
    focus: core.focus,
    startsOn: core.startsOn,
    today: core.today,
    min,
    max,
    intlLocale: core.intlLocale,
    t: core.t,
    mark,
    onPick: pick,
    onFocusDay: core.setFocus,
    onKey: core.onKey,
    onHover: setHover,
  };
  const focusInSecond = inMonth(core.focus, second);
  return (
    <PickerShell
      core={core}
      props={{ ...props, className: cn("udc:w-70", props.className) }}
      text={text}
      empty={!value?.from}
      onClear={() => onChange(null)}
      testIdBase="date-range-picker"
    >
      <div className="udc:flex udc:flex-col udc:gap-4 udc:sm:flex-row">
        <Month {...common} ym={core.first} holdsFocus={!focusInSecond} before={core.nav.before} />
        <Month {...common} ym={second} holdsFocus={focusInSecond} after={core.nav.after} />
      </div>
    </PickerShell>
  );
}
