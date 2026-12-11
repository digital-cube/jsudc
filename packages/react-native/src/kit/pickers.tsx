// The two primitives over optional peers (spec 2026-11-30 §7.4): `@react-native-community/
// datetimepicker` and `@react-native-community/slider`, reached only when one of these draws.
// Without the peer each falls back to something usable: a typed ISO date, a − / + stepper.
import { formatPatternParts, useUdcClock } from "@jsudc/react/headless";
import { type I18nDatePatterns, useDatePatterns } from "@jsudc/react/i18n";
import { CalendarDaysIcon, MinusIcon, PlusIcon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useIntlLocale } from "../i18n/useIntlLocale.js";
import { useKitT } from "../i18n/useKitT.js";
import { optionalDateTimePicker, optionalSlider } from "../platform/optional.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { useNativeUiKit } from "./context.js";
import { type DatePickerProps, MIN_TOUCH, type SliderProps } from "./types.js";

/**
 * `value` shown as the mode says, in the locale in effect. A `date` in the app's `dateFormat`,
 * a `datetime` in its `dateTimeFormat` (`<UdcProvider i18n={{ dateFormat }}>`), when set: the
 * picked wall time as the device reads it, the `date_format` transform's tokens.
 */
export function formatPickerValue(
  value: Date,
  mode: DatePickerProps["mode"],
  locale?: string,
  patterns?: Partial<I18nDatePatterns>,
): string {
  const pattern =
    mode === "datetime" ? patterns?.dateTime : mode === "time" ? undefined : patterns?.date;
  if (pattern && !Number.isNaN(value.getTime())) {
    const parts = {
      y: value.getFullYear(),
      m: value.getMonth() + 1,
      d: value.getDate(),
      hh: value.getHours(),
      mm: value.getMinutes(),
      ss: value.getSeconds(),
    };
    return formatPatternParts(parts, pattern, locale ?? "en");
  }
  const opts: Intl.DateTimeFormatOptions =
    mode === "time"
      ? { timeStyle: "short" }
      : mode === "datetime"
        ? { dateStyle: "medium", timeStyle: "short" }
        : { dateStyle: "medium" };
  return new Intl.DateTimeFormat(locale, opts).format(value);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The fallback's text for `value`: `YYYY-MM-DD`, `HH:MM` or both, local time. */
export function isoText(value: Date | null, mode: DatePickerProps["mode"]): string {
  if (!value) return "";
  const d = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  const t = `${pad(value.getHours())}:${pad(value.getMinutes())}`;
  return mode === "time" ? t : mode === "datetime" ? `${d} ${t}` : d;
}

/**
 * The fallback's parse: `null` for text that is not a whole date (or time) yet. A time with no
 * `base` lands on the day of `now` (epoch ms; the host's clock where the picker draws).
 */
export function parseIsoText(
  text: string,
  mode: DatePickerProps["mode"],
  base: Date | null,
  now: number = Date.now(),
): Date | null {
  const s = text.trim();
  const time = /^(\d{1,2}):(\d{2})$/;
  const date = /^(\d{4})-(\d{2})-(\d{2})$/;
  const both = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/;
  if (mode === "time") {
    const m = time.exec(s);
    if (!m) return null;
    const d = new Date(base ?? now);
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (mode === "datetime") {
    const m = both.exec(s);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const m = date.exec(s);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? null : d;
  }
  return null;
}

/** A date, time or both: the field shows the value; a tap opens the platform's picker. */
export function DatePicker(props: DatePickerProps) {
  const mod = optionalDateTimePicker();
  return mod ? <NativeDatePicker {...props} mod={mod} /> : <TypedDatePicker {...props} />;
}

function NativeDatePicker({
  value,
  onChange,
  label,
  mode = "date",
  minimumDate,
  maximumDate,
  clearable,
  disabled,
  testID,
  mod,
}: DatePickerProps & { mod: NonNullable<ReturnType<typeof optionalDateTimePicker>> }) {
  const { Sheet, Button } = useNativeUiKit();
  const theme = useUdcTheme();
  const t = useKitT();
  const locale = useIntlLocale();
  const patterns = useDatePatterns();
  // An empty value opens on the host's "now" (`UdcProvider now`).
  const clock = useUdcClock();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => value ?? new Date(clock()));
  const Picker = mod.default;
  const limits = {
    ...(minimumDate ? { minimumDate } : {}),
    ...(maximumDate ? { maximumDate } : {}),
  };
  const press = () => {
    const start = value ?? new Date(clock());
    const android = Platform.OS === "android" ? mod.DateTimePickerAndroid : undefined;
    if (android) {
      // Android's dialogs pick a date or a time; `datetime` is the one then the other.
      const first = mode === "time" ? "time" : "date";
      android.open({
        value: start,
        mode: first,
        ...limits,
        onChange: (event, date) => {
          if (event.type !== "set" || !date) return;
          if (mode !== "datetime") return onChange(date);
          android.open({
            value: date,
            mode: "time",
            onChange: (e2, d2) => e2.type === "set" && d2 && onChange(d2),
          });
        },
      });
      return;
    }
    setDraft(start);
    setOpen(true);
  };
  return (
    <>
      <DateField
        label={label}
        text={value ? formatPickerValue(value, mode, locale, patterns) : t("NO_DATE")}
        empty={!value}
        onPress={press}
        {...(clearable && value ? { onClear: () => onChange(null) } : {})}
        disabled={Boolean(disabled)}
        {...(testID ? { testID } : {})}
      />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        footer={
          <>
            <Button label={t("CANCEL")} variant="ghost" onPress={() => setOpen(false)} />
            <Button
              label={t("OK")}
              variant="primary"
              onPress={() => {
                setOpen(false);
                onChange(draft);
              }}
              {...(testID ? { testID: `${testID}-ok` } : {})}
            />
          </>
        }
      >
        <Picker
          value={draft}
          mode={mode}
          display={mode === "date" ? "inline" : "spinner"}
          themeVariant={theme.dark ? "dark" : "light"}
          accentColor={theme.colors.primary}
          {...limits}
          onChange={(_: unknown, date?: Date) => date && setDraft(date)}
        />
      </Sheet>
    </>
  );
}

function TypedDatePicker({
  value,
  onChange,
  label,
  mode = "date",
  disabled,
  testID,
}: DatePickerProps) {
  const { TextField } = useNativeUiKit();
  const clock = useUdcClock();
  const [text, setText] = useState(isoText(value, mode));
  const [error, setError] = useState<string | null>(null);
  const placeholder =
    mode === "time" ? "HH:MM" : mode === "datetime" ? "YYYY-MM-DD HH:MM" : "YYYY-MM-DD";
  return (
    <TextField
      label={label}
      value={text}
      placeholder={placeholder}
      editable={!disabled}
      clearable
      error={error}
      onChangeText={(next) => {
        setText(next);
        if (next.trim() === "") {
          setError(null);
          return onChange(null);
        }
        const parsed = parseIsoText(next, mode, value, clock());
        setError(parsed || next.length < placeholder.length ? null : placeholder);
        if (parsed) onChange(parsed);
      }}
      {...(testID ? { testID } : {})}
    />
  );
}

function DateField({
  label,
  text,
  empty,
  onPress,
  onClear,
  disabled,
  testID,
}: {
  label: string;
  text: string;
  empty: boolean;
  onPress: () => void;
  onClear?: () => void;
  disabled: boolean;
  testID?: string;
}) {
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: c.mutedForeground }]}>{label}</Text>
      <View
        style={[
          styles.box,
          { borderColor: c.input, backgroundColor: c.surface, borderRadius: theme.radius },
        ]}
      >
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${text}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onPress}
          style={styles.press}
        >
          <CalendarDaysIcon size={16} color={c.mutedForeground} />
          <Text
            style={[
              styles.value,
              {
                color: empty ? c.mutedForeground : c.foreground,
                fontFamily: fontFamilyOf(theme, "sans"),
              },
            ]}
          >
            {text}
          </Text>
        </Pressable>
        {onClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("CLEAR")}
            onPress={onClear}
            style={styles.clear}
          >
            <XIcon size={16} color={c.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** A number on a track; without the slider peer, − and + buttons. */
export function Slider({
  value,
  onValueChange,
  onSlidingComplete,
  minimumValue,
  maximumValue,
  step = 1,
  label,
  disabled,
  testID,
}: SliderProps) {
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  const Native = optionalSlider();
  const clamp = (v: number) => Math.min(maximumValue, Math.max(minimumValue, v));
  const nudge = (dir: 1 | -1) => {
    const next = clamp(value + dir * step);
    onValueChange(next);
    onSlidingComplete?.(next);
  };
  const a11y = {
    accessibilityRole: "adjustable" as const,
    accessibilityLabel: label,
    accessibilityValue: { min: minimumValue, max: maximumValue, now: value },
    accessibilityActions: [{ name: "increment" as const }, { name: "decrement" as const }],
    onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) =>
      nudge(e.nativeEvent.actionName === "increment" ? 1 : -1),
  };
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: c.mutedForeground }]}>{label}</Text>
      {Native ? (
        <View accessible {...a11y} testID={testID} style={styles.track}>
          <Native
            value={value}
            minimumValue={minimumValue}
            maximumValue={maximumValue}
            step={step}
            disabled={disabled}
            onValueChange={onValueChange}
            onSlidingComplete={onSlidingComplete}
            minimumTrackTintColor={c.primary}
            maximumTrackTintColor={c.borderStrong}
            thumbTintColor={c.primary}
            style={styles.native}
          />
        </View>
      ) : (
        <View accessible {...a11y} testID={testID} style={styles.stepper}>
          <IconButton
            icon={MinusIcon}
            label={t("DECREASE")}
            onPress={() => nudge(-1)}
            disabled={Boolean(disabled) || value <= minimumValue}
          />
          <Text style={[styles.value, styles.stepValue, { color: c.foreground }]}>{value}</Text>
          <IconButton
            icon={PlusIcon}
            label={t("INCREASE")}
            onPress={() => nudge(1)}
            disabled={Boolean(disabled) || value >= maximumValue}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  fieldLabel: { fontSize: 13, fontWeight: "500" },
  box: { flexDirection: "row", alignItems: "center", borderWidth: 1, minHeight: MIN_TOUCH },
  press: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 12,
  },
  value: { fontSize: 16 },
  clear: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { minHeight: MIN_TOUCH, justifyContent: "center" },
  native: { width: "100%", height: MIN_TOUCH },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepValue: { minWidth: 48, textAlign: "center" },
});
