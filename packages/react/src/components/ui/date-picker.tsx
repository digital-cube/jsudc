// The default kit's date pickers (J7): an outline trigger and the kit's `Calendar` (L10) in a
// popover, built by hand on the kit's `Popover` (no calendar dependency). The grid, its focus and
// its keys are `calendar.tsx`; this file is the trigger, the clear control and the popover.
import { CalendarDays, X } from "lucide-react";
import { forwardRef, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import {
  type DateRange,
  formatPickerDate,
  formatPickerRange,
  parseIsoDay,
} from "../../datepicker/model.js";
import { useI18nOptional } from "../../i18n/i18n.js";
import { cn } from "../../lib/utils.js";
import type {
  UiDatePickerBaseProps,
  UiDatePickerProps,
  UiDateRangePickerProps,
} from "../../ui-kit/types.js";
import { Calendar, usePickerI18n, usePickerParts } from "./calendar.js";

// ---------- What the picker reads around it ----------

/**
 * The pattern a picker shows its day in: its own `format`, else the app's `dateFormat`
 * (`<UdcI18nProvider dateFormat>`), else `undefined`, the locale's medium date.
 */
function useDefaultFormat(format: string | undefined): string | undefined {
  const app = useI18nOptional()?.dateFormat;
  return format ?? app;
}

// ---------- The trigger ----------

/*
 * P6: the trigger reads the field tokens (`--udc-field-*`, input.tsx's `FIELD_TOKENS`), so a form
 * that sets them draws its pickers like its inputs. While unset it keeps 0.23.0's look: the
 * font size, radius, padding and shadow are the Input's fallbacks too (13 px, `rounded-md`,
 * 0 / 10 px, `shadow-xs`); the border keeps its own `border-strong` at 80% where the Input's is
 * `--input`. The height is the shell's (`--udc-field-height`, 32 px); the trigger fills it.
 */
const triggerClass = cn(
  "udc:inline-flex udc:h-full udc:w-full udc:min-w-0 udc:items-center udc:gap-2 udc:border udc:bg-surface udc:text-left udc:text-foreground udc:transition-colors",
  "udc:text-[length:var(--udc-field-font-size,13px)]",
  "udc:rounded-[var(--udc-field-radius,calc(var(--radius)*0.75))]",
  "udc:border-[color:var(--udc-field-border,color-mix(in_oklab,var(--color-border-strong)_80%,transparent))]",
  "udc:p-[var(--udc-field-padding,0_0.625rem)]",
  "udc:shadow-[shadow:var(--udc-field-shadow,0_1px_2px_0_#0000000d)]",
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
  /** P6: the icon before the text; `undefined` draws `CalendarDays`, `null` none. */
  icon?: ReactNode;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onClick?: () => void;
}

/** The button the popover opens from; forwards its ref (the kit's trigger merges into it). */
const Trigger = forwardRef<HTMLButtonElement, TriggerProps>(function Trigger(
  { id, text, empty, label, invalid, disabled, testId, icon, onKeyDown, clearRoom, ...rest },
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
      {icon === undefined ? (
        <CalendarDays aria-hidden className="udc:size-4 udc:shrink-0 udc:text-muted-foreground" />
      ) : icon === null ? null : (
        <span
          aria-hidden
          data-part="date-picker-icon"
          className="udc:inline-flex udc:shrink-0 udc:text-muted-foreground udc:[&_svg]:size-4"
        >
          {icon}
        </span>
      )}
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

// ---------- What both pickers share: open state, the trigger's keys ----------

function usePickerCore({ defaultOpen, autoFocus, onOpenChange }: UiDatePickerBaseProps) {
  const { t, intlLocale } = usePickerI18n();
  const [open, setOpenState] = useState(!!defaultOpen);
  // Each opening draws a fresh calendar (the `key`): focus and month start again at the value.
  const [session, setSession] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const setOpen = (next: boolean) => {
    if (next) setSession((n) => n + 1);
    setOpenState(next);
    onOpenChange?.(next);
  };

  useEffect(() => {
    if (autoFocus && !defaultOpen) triggerRef.current?.focus();
  }, [autoFocus, defaultOpen]);

  /** Close, and give the focus back to the trigger. */
  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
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

  return { t, intlLocale, open, session, setOpen, close, triggerRef, onPanelKey, onTriggerKey };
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
  } = usePickerParts();
  const { t } = core;
  const testId = props["data-testid"];
  const clear = !!props.clearable && !empty && !props.disabled;
  return (
    <div
      className={cn(
        "udc:relative udc:inline-flex udc:h-[var(--udc-field-height,2rem)] udc:w-60 udc:max-w-full udc:min-w-0",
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
            icon={props.icon}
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
          <div onKeyDown={core.onPanelKey}>{children}</div>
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
  const { value, onChange, placeholder, format, min, max, weekStartsOn } = props;
  const core = usePickerCore(props);
  const pattern = useDefaultFormat(format);
  const iso = parseIsoDay(value) ? value : null;
  const text = iso
    ? formatPickerDate(iso, core.intlLocale, pattern)
    : (placeholder ?? core.t("APP", "DATE_PICK"));
  return (
    <PickerShell
      core={core}
      props={props}
      text={text}
      empty={!iso}
      onClear={() => onChange(null)}
      testIdBase="date-picker"
    >
      <Calendar
        key={core.session}
        mode="single"
        value={iso}
        onChange={(day) => {
          onChange(day);
          core.close();
        }}
        months={1}
        min={min}
        max={max}
        autoFocus={core.open}
        weekStartsOn={weekStartsOn}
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
  const { value, onChange, placeholder, format, min, max, weekStartsOn } = props;
  // The half-picked range lives here until the second pick: the host hears only whole ranges.
  const [draft, setDraft] = useState<DateRange | null>(null);
  const core = usePickerCore({
    ...props,
    onOpenChange: (open) => {
      // A half-picked range is dropped when the calendar closes.
      setDraft(null);
      props.onOpenChange?.(open);
    },
  });
  const pattern = useDefaultFormat(format);
  const text = value?.from
    ? formatPickerRange(value, core.intlLocale, pattern)
    : (placeholder ?? core.t("APP", "DATE_PICK_RANGE"));
  return (
    <PickerShell
      core={core}
      props={{ ...props, className: cn("udc:w-70", props.className) }}
      text={text}
      empty={!value?.from}
      onClear={() => onChange(null)}
      testIdBase="date-range-picker"
    >
      <Calendar
        key={core.session}
        mode="range"
        value={draft ?? value}
        onChange={(next) => {
          if (next?.from && next.to) {
            onChange(next);
            core.close();
          } else setDraft(next);
        }}
        months={2}
        min={min}
        max={max}
        autoFocus={core.open}
        weekStartsOn={weekStartsOn}
      />
    </PickerShell>
  );
}
