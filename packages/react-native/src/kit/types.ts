// The native UI kit contract (spec 2026-11-30 §7.4), the counterpart of the web's `UiKit`: every
// primitive the package's components draw with, typed by the props they pass. The package's own
// kit is the default; a host replaces any primitive through `UdcProvider kit`. Every control has
// an accessibility role and label, and a touch target of at least 44 dp.
import type { ComponentType, ReactNode, Ref } from "react";
import type { ScrollViewInstance } from "react-native";

/** An icon: lucide-react-native's components fit, as does any component taking these two. */
export type NativeIcon = ComponentType<{ size?: number; color?: string }>;

/** The tones of `@jsudc/react/headless` (`UdcTone`), drawn from the theme's `sem*` colours. */
export type KitTone = "accent" | "success" | "warning" | "danger" | "info" | "muted";

interface Base {
  testID?: string;
}

export type ButtonVariant = "primary" | "outline" | "ghost" | "danger";

export interface ButtonProps extends Base {
  /** The text; also the accessibility label unless `accessibilityLabel` is given. */
  label: string;
  onPress?: () => void;
  /** Default `outline`. */
  variant?: ButtonVariant;
  /** `sm` is shorter to look at; its touch target stays 44 dp. */
  size?: "sm" | "md";
  icon?: NativeIcon;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses. */
  loading?: boolean;
  accessibilityLabel?: string;
}

export interface IconButtonProps extends Base {
  icon: NativeIcon;
  /** Required: an icon has no text, so this is what a screen reader says. */
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Drawn pressed (a toggle that is on). */
  selected?: boolean;
}

export interface TextFieldProps extends Base {
  value: string;
  onChangeText: (text: string) => void;
  /** Drawn above the field and read as its label. */
  label?: string;
  /** The accessibility label when there is no visible `label`. */
  accessibilityLabel?: string;
  placeholder?: string;
  /** Drawn under the field in the danger tone; marks the field invalid. */
  error?: string | null;
  keyboardType?: "default" | "numeric" | "decimal-pad" | "email-address" | "url" | "phone-pad";
  secureTextEntry?: boolean;
  multiline?: boolean;
  autoFocus?: boolean;
  /** Default: the platform's (sentences). `none` for a name or a code. */
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  /** Default: the platform's. `false` for a name or a code. */
  autoCorrect?: boolean;
  /** A monospaced value (a field name). */
  mono?: boolean;
  editable?: boolean;
  /** A clear (×) button while the field holds text. */
  clearable?: boolean;
  /** A search field: the magnifier, the `search` return key. */
  search?: boolean;
  onSubmitEditing?: () => void;
  onBlur?: () => void;
}

export interface SwitchProps extends Base {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}

export interface CheckboxProps extends Base {
  /** `mixed`: some of a group (a page partly selected). */
  checked: boolean | "mixed";
  onChange: (checked: boolean) => void;
  label: string;
  /** Hide the text, keep it as the accessibility label (a row's checkbox). */
  hideLabel?: boolean;
  disabled?: boolean;
}

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
  icon?: NativeIcon;
  /** Drawn dimmed and not chosen by a tap (a tab without a registered renderer). */
  disabled?: boolean;
}

export interface SegmentedProps<T extends string = string> extends Base {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** The group's accessibility label. */
  label: string;
  /** A tap on a disabled option (to say why it is disabled). */
  onDisabledPress?: (value: T) => void;
  /** Scroll sideways instead of squeezing the options (more than four). */
  scrollable?: boolean;
}

export interface ChipProps extends Base {
  label: string;
  selected?: boolean;
  tone?: KitTone;
  icon?: NativeIcon;
  onPress?: () => void;
  /** A remove (×) button; its label is "Remove {label}" by the caller. */
  onRemove?: () => void;
  removeLabel?: string;
}

export interface SheetProps extends Base {
  open: boolean;
  onClose: () => void;
  title?: string;
  children?: ReactNode;
  /** The sheet's height as a share of the screen at most. Default 0.85. */
  maxHeight?: number;
  /** Fixed content under the scrolling body (a sheet's Apply / Cancel row). */
  footer?: ReactNode;
  /** The scrolling body, to scroll a part of it into view (the record sheet's focused field). */
  scrollRef?: Ref<ScrollViewInstance>;
}

export interface MenuItem {
  key: string;
  label: string;
  icon?: NativeIcon;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export interface MenuProps extends Base {
  open: boolean;
  onClose: () => void;
  title?: string;
  items: readonly MenuItem[];
}

export interface DialogProps extends Base {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** The confirm button in the danger tone (a delete). */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export interface PickerOption<T = string> {
  value: T;
  label: string;
  description?: string;
  icon?: NativeIcon;
}

export interface PickerProps<T = string> extends Base {
  open: boolean;
  onClose: () => void;
  title: string;
  options: readonly PickerOption<T>[];
  /** The chosen value(s): one, or several with `multiple`. */
  value?: T | readonly T[] | null;
  multiple?: boolean;
  /** A tap on an option; a single picker closes itself after it. */
  onSelect: (value: T) => void;
  /** Show the search field. Default: more than eight options. */
  searchable?: boolean;
  /** For options loaded as the user types (a lookup): called with the text. */
  onSearch?: (text: string) => void;
  loading?: boolean;
  footer?: ReactNode;
}

export interface DatePickerProps extends Base {
  value: Date | null;
  onChange: (value: Date | null) => void;
  label: string;
  mode?: "date" | "time" | "datetime";
  minimumDate?: Date;
  maximumDate?: Date;
  /** Offer clearing the value. */
  clearable?: boolean;
  disabled?: boolean;
}

export interface SliderProps extends Base {
  value: number;
  onValueChange: (value: number) => void;
  /** Called once when the user lets go. */
  onSlidingComplete?: (value: number) => void;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  label: string;
  disabled?: boolean;
}

export interface SpinnerProps extends Base {
  size?: "small" | "large";
  /** Read by a screen reader. Default "Loading". */
  label?: string;
}

export interface SkeletonProps extends Base {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
}

export interface Toast {
  id: string;
  message: string;
  tone?: KitTone;
  /** One button on the toast ("Undo"). */
  action?: { label: string; onPress: () => void };
  /** ms before it goes; `0` stays until dismissed. Default 4000. */
  durationMs?: number;
}

export interface ToasterProps extends Base {
  toasts: readonly Toast[];
  onDismiss: (id: string) => void;
}

/**
 * Every primitive the package draws with. `UdcProvider kit` takes a partial kit: what it leaves
 * out is the package's own.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export interface NativeUiKit {
  Button: ComponentType<ButtonProps>;
  IconButton: ComponentType<IconButtonProps>;
  TextField: ComponentType<TextFieldProps>;
  Switch: ComponentType<SwitchProps>;
  Checkbox: ComponentType<CheckboxProps>;
  Segmented: ComponentType<SegmentedProps>;
  Chip: ComponentType<ChipProps>;
  Sheet: ComponentType<SheetProps>;
  Menu: ComponentType<MenuProps>;
  Dialog: ComponentType<DialogProps>;
  // biome-ignore lint/suspicious/noExplicitAny: a picker of any value type.
  Picker: ComponentType<PickerProps<any>>;
  DatePicker: ComponentType<DatePickerProps>;
  Slider: ComponentType<SliderProps>;
  Spinner: ComponentType<SpinnerProps>;
  Skeleton: ComponentType<SkeletonProps>;
  Toaster: ComponentType<ToasterProps>;
}

/** The smallest touch target, in dp (Apple's 44 pt, above Material's 48 dp minus padding). */
export const MIN_TOUCH = 44;
