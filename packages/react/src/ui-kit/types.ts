// The UI kit contract: every primitive the renderers draw, typed by the props
// they actually pass and nothing more. The Radix + Tailwind kit in
// `components/ui` is the default implementation (`@jsudc/react/ui`); a host
// hands another one to `UdcUiProvider` (or `UdcProvider kit={…}`).
//
// Kept narrow on purpose: an adapter over MUI, Ant or a host's shadcn copy has
// to implement exactly this, so a prop goes in when a renderer starts using it.

import type {
  ChangeEvent,
  ComponentType,
  CSSProperties,
  FocusEventHandler,
  HTMLInputTypeAttribute,
  KeyboardEventHandler,
  MouseEventHandler,
  PointerEventHandler,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
} from "react";
import type { DateRange, Weekday } from "../datepicker/model.js";

/** What the renderers put on nearly every primitive. */
interface Base {
  className?: string;
  "data-testid"?: string;
}

/** A cancellable event: the renderers only ever call `preventDefault()` on it. */
export interface PreventableEvent {
  preventDefault(): void;
}

// ---------- Buttons and fields ----------

export type ButtonVariant = "primary" | "outline" | "ghost" | "subtle" | "danger";
export type ButtonSize = "sm" | "md" | "icon" | "icon-sm";

export interface UiButtonProps extends Base {
  /** Default `outline`. */
  variant?: ButtonVariant;
  /** Default `md`; `icon` and `icon-sm` are square. */
  size?: ButtonSize;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onPointerDown?: PointerEventHandler<HTMLButtonElement>;
  "aria-label"?: string;
  /** 0.22.0: the pager's current page number (`"page"`). */
  "aria-current"?: "page";
  /**
   * 0.22.0: a button that takes no click but stays in the reading order (the pager's current
   * page); `disabled` would take it out.
   */
  "aria-disabled"?: boolean;
  children?: ReactNode;
}

export interface UiInputProps extends Base {
  ref?: Ref<HTMLInputElement>;
  id?: string;
  type?: HTMLInputTypeAttribute;
  value?: string | number;
  defaultValue?: string | number;
  placeholder?: string;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  readOnly?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
  spellCheck?: boolean;
  inputMode?: "text" | "numeric" | "decimal" | "search";
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  onPointerDown?: PointerEventHandler<HTMLInputElement>;
}

/** A native `<select>` with `<option>` children: keyboard and test friendly. */
export interface UiNativeSelectProps extends Base {
  id?: string;
  value?: SelectHTMLAttributes<HTMLSelectElement>["value"];
  disabled?: boolean;
  "aria-label"?: string;
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void;
  children?: ReactNode;
}

export interface UiCheckboxProps extends Base {
  id?: string;
  checked: boolean;
  /** (0.19.0, optional) The box cannot be changed: the columns menu's non-hideable column. */
  disabled?: boolean;
  /**
   * (P5, optional) The mixed state, drawn over `checked`: the table's header box while some of
   * the page is selected (`UdcDataView selectControl="kit"`). A kit that ignores it shows
   * `checked`.
   */
  indeterminate?: boolean;
  /** (P5, optional) The box's accessible name: a selection checkbox's "Select row". */
  "aria-label"?: string;
  onCheckedChange: (checked: boolean | "indeterminate") => void;
}

export interface SelectOption {
  value: string;
  label: string;
}

/** A single choice from a list. `value` is never "" (Radix reserves it); `undefined` shows the placeholder. */
export interface UiSelectProps extends Base {
  value: string | undefined;
  onValueChange: (v: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  "aria-label"?: string;
}

export interface SegmentedOption<V extends string> {
  value: V;
  label: ReactNode;
  testId?: string;
  /** Shown, not choosable; `tooltip` says why. */
  disabled?: boolean;
  tooltip?: string;
}

/** A single-choice segmented control (pages | infinite, table | cards, en | sr). */
export interface UiSegmentedProps<V extends string> extends Base {
  value: V;
  onChange: (v: V) => void;
  options: readonly SegmentedOption<V>[];
  "aria-label": string;
}

// ---------- Small pieces ----------

export interface UiSkeletonProps extends Base {
  style?: CSSProperties;
}

export interface UiKbdProps {
  className?: string;
  children?: ReactNode;
}

export interface UiSpinnerProps {
  className?: string;
}

// ---------- Dialog ----------

/** A controlled modal dialog. */
export interface UiDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: ReactNode;
}

/** The dialog panel: a title row with a close button, then `children` (`DialogBody`, `DialogFooter`). */
export interface UiDialogContentProps extends Base {
  title: ReactNode;
  description?: ReactNode;
  role?: "dialog" | "alertdialog";
  "data-mode"?: string;
  /** `preventDefault()` keeps the dialog open (a save in flight). */
  onEscapeKeyDown?: (e: PreventableEvent) => void;
  onInteractOutside?: (e: PreventableEvent) => void;
  /**
   * The dialog closed and is about to give the focus back to what had it
   * (J8c, optional): `preventDefault()` to put it elsewhere (the planner's
   * "Move to…" gives it to the moved bar). A kit that does not call it leaves
   * the caller to move the focus a moment later.
   */
  onCloseAutoFocus?: (e: PreventableEvent) => void;
  children?: ReactNode;
}

export interface UiBlockProps {
  className?: string;
  children?: ReactNode;
}

// ---------- Menus, popovers, tooltips ----------

/**
 * A trigger renders its own button unless `asChild`: then it merges its
 * behaviour into its single child element, which must forward a ref.
 */
export interface UiTriggerProps extends Base {
  asChild?: boolean;
  "aria-label"?: string;
  children?: ReactNode;
}

/** An uncontrolled menu that opens from its trigger. */
export interface UiDropdownMenuProps {
  /** `false`: the page behind stays interactive while the menu is open. */
  modal?: boolean;
  /**
   * Controlled (0.5.0, optional): the menu is open while `true`. A row's
   * actions menu sets it to open from the keyboard and on right-click; a kit
   * that ignores it still opens the menu from its trigger.
   */
  open?: boolean;
  /** The menu wants to open or close (its trigger, Escape, a click outside, an item chosen). */
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export interface UiDropdownMenuContentProps extends Base {
  align?: "start" | "center" | "end";
  /**
   * The menu closed and is about to give the focus back to its trigger
   * (0.5.0, optional): `preventDefault()` to put it elsewhere (a row's menu
   * gives it back to the row).
   */
  onCloseAutoFocus?: (e: PreventableEvent) => void;
  children?: ReactNode;
}

export interface UiDropdownMenuItemProps extends Base {
  tone?: "default" | "danger";
  disabled?: boolean;
  /** A hint on hover (the kanban's disabled Delete says why). */
  title?: string | undefined;
  /** Runs on click or Enter; the menu then closes. */
  onSelect?: () => void;
  children?: ReactNode;
}

/** A submenu (M1, 0.21.0): its `DropdownMenuSubTrigger` and `DropdownMenuSubContent`. */
export interface UiDropdownMenuSubProps {
  /** Controlled, optional: the submenu is open while `true`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

/** The row that opens a submenu (hover, ArrowRight, Enter); the kit draws its chevron. */
export interface UiDropdownMenuSubTriggerProps extends Base {
  disabled?: boolean;
  children?: ReactNode;
}

/** A submenu's items, drawn beside its trigger. */
export interface UiDropdownMenuSubContentProps extends Base {
  children?: ReactNode;
}

/** One choice among its radio items (M1, 0.21.0). */
export interface UiDropdownMenuRadioGroupProps extends Base {
  /** The chosen item's `value`. */
  value?: string;
  /** An item was chosen: its `value`. */
  onValueChange?: (value: string) => void;
  children?: ReactNode;
}

/** A choice of a radio group, marked when it is the group's `value` (`aria-checked`). */
export interface UiDropdownMenuRadioItemProps extends Base {
  value: string;
  disabled?: boolean;
  /** Runs on click or Enter, before the group's `onValueChange`; the menu then closes. */
  onSelect?: () => void;
  children?: ReactNode;
}

/** Controlled when `open` is given, otherwise it toggles from its trigger. */
export interface UiPopoverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export interface UiPopoverContentProps extends Base {
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  collisionPadding?: number;
  "data-event-id"?: string;
  /** The panel's accessible name (0.16.0, optional): the date picker's "Choose a date". */
  "aria-label"?: string;
  /** `preventDefault()` keeps the focus where it was. */
  onOpenAutoFocus?: (e: PreventableEvent) => void;
  children?: ReactNode;
}

/** Positions the popover at an element that is not its trigger (a calendar event). */
export interface UiPopoverAnchorProps {
  virtualRef: { current: { getBoundingClientRect(): DOMRect } };
}

/** A hover / focus label on its single child, which must forward a ref. */
export interface UiTipProps {
  label: ReactNode;
  children: ReactNode;
}

// ---------- Date pickers ----------

/** What `DatePicker` and `DateRangePicker` share (0.16.0). */
export interface UiDatePickerBaseProps extends Base {
  id?: string;
  /** Shown while there is no value. Default "Pick a day" / "Pick a range", translated. */
  placeholder?: string;
  /** 0 = Sunday … 6 = Saturday. Default: the locale's first day where `Intl` tells it, else Monday. */
  weekStartsOn?: Weekday;
  /**
   * The text of a value, in the `date_format` transform's tokens (`DD/MM/YYYY`, `DD. MMM YYYY`).
   * Default: the locale's medium date (`Dec 11, 2026`).
   */
  format?: string;
  /** The first and last day that can be picked, ISO `YYYY-MM-DD`. */
  min?: string | null;
  max?: string | null;
  /** A clear control on the trigger while there is a value. */
  clearable?: boolean;
  disabled?: boolean;
  /** Names the trigger for a screen reader; the value is read after it. */
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  /** Open the calendar on mount, with the focus on the selected day (an inline editor). */
  defaultOpen?: boolean;
  /** Focus the trigger on mount. */
  autoFocus?: boolean;
  /** The calendar opened or closed. */
  onOpenChange?: (open: boolean) => void;
  /**
   * (P6) The trigger's icon, before the text, drawn 16 px in the muted colour. Default the
   * `CalendarDays` icon; `null` draws none.
   */
  icon?: ReactNode;
}

/** One civil date, ISO `YYYY-MM-DD` (no zone moves it); `null` when empty. */
export interface UiDatePickerProps extends UiDatePickerBaseProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

/**
 * A span of civil dates: the first click picks `from`, the second `to` and calls `onChange`
 * once; `null` when cleared.
 */
export interface UiDateRangePickerProps extends UiDatePickerBaseProps {
  value: DateRange | null;
  onChange: (value: DateRange | null) => void;
}

/** What a `Calendar` takes in either mode (L10, 0.20.0). */
export interface UiCalendarBaseProps extends Base {
  /** How many months side by side. Default 1. */
  months?: 1 | 2;
  /** 0 = Sunday … 6 = Saturday. Default: the locale's first day where `Intl` tells it, else Monday. */
  weekStartsOn?: Weekday;
  /** The first and last day that can be picked, ISO `YYYY-MM-DD`. */
  min?: string | null;
  max?: string | null;
  /** More days that cannot be picked (ISO `YYYY-MM-DD`): drawn disabled, the keys still visit them. */
  isDayDisabled?: (day: string) => boolean;
  /**
   * The first month shown, `YYYY-MM`, with `onMonthChange`: the month buttons and the keys ask
   * for another one. Leave it out and the calendar keeps its own, starting at the value or today.
   */
  month?: string;
  onMonthChange?: (month: string) => void;
  /** Under the grid: a Clear or Apply button, a note. */
  footer?: ReactNode;
  /** Move the focus to the focused day on mount (the pickers' popover does). */
  autoFocus?: boolean;
  /** Names the calendar (a `role="group"`) where nothing around it does. */
  "aria-label"?: string;
}

/** One day: a click picks it. */
export interface UiCalendarSingleProps extends UiCalendarBaseProps {
  mode: "single";
  /** ISO `YYYY-MM-DD`, `null` when nothing is picked. */
  value: string | null;
  onChange: (value: string | null) => void;
}

/**
 * A span of days, controlled to the half-picked step: the first click calls `onChange` with
 * `{ from, to: null }`, the second with the whole range; a click before `from`, or after a whole
 * range, starts a new one (`pickRange`).
 */
export interface UiCalendarRangeProps extends UiCalendarBaseProps {
  mode: "range";
  value: DateRange | null;
  onChange: (value: DateRange | null) => void;
}

/**
 * The month grid with its navigation, inline: no trigger, no popover (L10). The pickers draw it in
 * their popover; a host puts it in its own popover or on a page.
 */
export type UiCalendarProps = UiCalendarSingleProps | UiCalendarRangeProps;

// ---------- Toasts ----------

export type ToastVariant = "info" | "success" | "warning" | "danger";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
}

// ---------- The kit ----------

/**
 * Every primitive the renderers draw. Hand one to `UdcUiProvider kit={…}` (or
 * `UdcProvider kit={…}`); without a provider the renderers use `defaultUiKit`
 * from `@jsudc/react/ui`. A kit is read once per render, so keep the object
 * stable (a module constant), and `useToast` is called as a hook.
 */
export interface UiKit {
  Button: ComponentType<UiButtonProps>;
  Input: ComponentType<UiInputProps>;
  NativeSelect: ComponentType<UiNativeSelectProps>;
  Checkbox: ComponentType<UiCheckboxProps>;
  Select: ComponentType<UiSelectProps>;
  Segmented: <V extends string>(props: UiSegmentedProps<V>) => ReactNode;
  Spinner: ComponentType<UiSpinnerProps>;
  Skeleton: ComponentType<UiSkeletonProps>;
  Kbd: ComponentType<UiKbdProps>;

  Dialog: ComponentType<UiDialogProps>;
  DialogContent: ComponentType<UiDialogContentProps>;
  /** The scrolling middle of a dialog. */
  DialogBody: ComponentType<UiBlockProps>;
  /** The button row at the bottom of a dialog. */
  DialogFooter: ComponentType<UiBlockProps>;

  DropdownMenu: ComponentType<UiDropdownMenuProps>;
  DropdownMenuTrigger: ComponentType<UiTriggerProps>;
  DropdownMenuContent: ComponentType<UiDropdownMenuContentProps>;
  DropdownMenuItem: ComponentType<UiDropdownMenuItemProps>;
  DropdownMenuLabel: ComponentType<UiBlockProps>;
  DropdownMenuSeparator: ComponentType<{ className?: string }>;
  /**
   * A submenu and its parts, and radio items (M1, 0.21.0): a kanban card's menu (`kanban.cardMenu`)
   * is built with them. Optional: a kit without them gets the default ones (Radix), which work
   * inside a kit's own `DropdownMenu` only when that is Radix's too.
   */
  DropdownMenuSub?: ComponentType<UiDropdownMenuSubProps>;
  DropdownMenuSubTrigger?: ComponentType<UiDropdownMenuSubTriggerProps>;
  DropdownMenuSubContent?: ComponentType<UiDropdownMenuSubContentProps>;
  DropdownMenuRadioGroup?: ComponentType<UiDropdownMenuRadioGroupProps>;
  DropdownMenuRadioItem?: ComponentType<UiDropdownMenuRadioItemProps>;

  Popover: ComponentType<UiPopoverProps>;
  PopoverTrigger: ComponentType<UiTriggerProps>;
  PopoverContent: ComponentType<UiPopoverContentProps>;
  PopoverAnchor: ComponentType<UiPopoverAnchorProps>;

  /** Mounted once by the host around the view; `Tip` may need it. */
  TooltipProvider: ComponentType<{ children: ReactNode }>;
  Tip: ComponentType<UiTipProps>;

  /** Mounted once by the host around the view: the toast stack and its viewport. */
  Toaster: ComponentType<{ children: ReactNode }>;
  /** A hook: returns the function that shows a toast. */
  useToast: () => { toast: (t: ToastInput) => void };

  /**
   * A date field: a trigger and a month grid in a popover (0.16.0). Optional: a kit without it
   * gets the default one, drawn with this kit's `Popover` and `Button`.
   */
  DatePicker?: ComponentType<UiDatePickerProps>;
  /** A range of dates over two months (0.16.0). Optional, like `DatePicker`. */
  DateRangePicker?: ComponentType<UiDateRangePickerProps>;
  /** The month grid inline, single or range (L10, 0.20.0). Optional, like `DatePicker`. */
  Calendar?: ComponentType<UiCalendarProps>;
}

/** The kit as the renderers read it (`useUiKit()`): the optional slots filled with the defaults. */
export type ResolvedUiKit = UiKit &
  Required<
    Pick<
      UiKit,
      | "DatePicker"
      | "DateRangePicker"
      | "Calendar"
      | "DropdownMenuSub"
      | "DropdownMenuSubTrigger"
      | "DropdownMenuSubContent"
      | "DropdownMenuRadioGroup"
      | "DropdownMenuRadioItem"
    >
  >;
