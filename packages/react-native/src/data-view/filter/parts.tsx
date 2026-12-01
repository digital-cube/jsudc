// The filter builder's small controls on a phone: a two-way toggle whose labels wrap rather than
// clip, a select button that opens a picker sheet, a value input that marks itself while empty,
// and the multi-select pickers of an enum and a lookup field.
import type { FieldDef, LookupDef } from "@jsudc/core";
import {
  keyString,
  LOOKUP_OPTIONS_LIMIT,
  lookupExtras,
  useLookupLabels,
  useLookupOptions,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { ChevronDownIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useNativeUiKit } from "../../kit/context.js";
import { MIN_TOUCH, type PickerOption } from "../../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../../theme/theme.js";

export interface ToggleOption<T extends string> {
  value: T;
  label: string;
  testID: string;
}

/**
 * Two choices side by side; the chosen one drawn in `tone`. Each label keeps the width it needs:
 * when the two do not fit, the second goes under the first instead of either being squeezed.
 */
export function Toggle<T extends string>({
  value,
  options,
  onChange,
  label,
  tone,
}: {
  value: T;
  options: readonly [ToggleOption<T>, ToggleOption<T>];
  onChange: (value: T) => void;
  label: string;
  tone: string;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.toggle, { backgroundColor: c.muted, borderRadius: theme.radius }]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={o.testID}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => onChange(o.value)}
            style={[
              styles.toggleItem,
              on && {
                backgroundColor: c.surface,
                borderRadius: Math.max(theme.radius - 2, 0),
              },
            ]}
          >
            <Text
              style={[
                styles.toggleLabel,
                {
                  color: on ? tone : c.mutedForeground,
                  fontWeight: on ? "700" : "500",
                  fontFamily: fontFamilyOf(theme, "sans"),
                },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A select's face: what is chosen (wrapping, never cut), the chevron; dashed while empty. */
export function SelectButton({
  text,
  placeholder,
  label,
  missing,
  onPress,
  testID,
}: {
  text: string | null;
  placeholder: string;
  label: string;
  missing?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={text ? `${label}: ${text}` : label}
      accessibilityState={{ invalid: Boolean(missing) } as object}
      onPress={onPress}
      style={({ pressed }) => [
        styles.select,
        {
          borderColor: missing ? c.semWarning : c.input,
          borderStyle: missing ? "dashed" : "solid",
          backgroundColor: pressed ? c.hover : c.surface,
          borderRadius: theme.radius,
        },
      ]}
    >
      <Text
        style={[
          styles.selectText,
          {
            color: text ? c.foreground : c.mutedForeground,
            fontFamily: fontFamilyOf(theme, "sans"),
          },
        ]}
      >
        {text ?? placeholder}
      </Text>
      <ChevronDownIcon size={16} color={c.mutedForeground} />
    </Pressable>
  );
}

/** A value typed in: the platform's keyboard for numbers; dashed while empty. */
export function ValueInput({
  value,
  onChange,
  label,
  placeholder,
  numeric,
  testID,
}: {
  value: string;
  onChange: (text: string) => void;
  label: string;
  placeholder: string;
  numeric?: boolean;
  testID: string;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const missing = value.trim() === "";
  return (
    <TextInput
      testID={testID}
      value={value}
      onChangeText={onChange}
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={c.mutedForeground}
      keyboardType={numeric ? "numeric" : "default"}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="done"
      selectionColor={c.primary}
      style={[
        styles.input,
        {
          color: c.foreground,
          borderColor: missing ? c.semWarning : c.input,
          borderStyle: missing ? "dashed" : "solid",
          backgroundColor: c.surface,
          borderRadius: theme.radius,
          fontFamily: fontFamilyOf(theme, "sans"),
        },
      ]}
    />
  );
}

const toggleIn = (list: readonly unknown[], raw: unknown): unknown[] => {
  const k = keyString(raw);
  return list.some((v) => keyString(v) === k)
    ? list.filter((v) => keyString(v) !== k)
    : [...list, raw];
};

/** An enum field's options, several at once; searchable past eight. */
export function EnumPick({
  options,
  value,
  onChange,
  testID,
  label,
}: {
  options: readonly string[];
  value: readonly unknown[];
  onChange: (values: unknown[]) => void;
  testID: string;
  label: string;
}) {
  const { Picker, Button } = useNativeUiKit();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SelectButton
        testID={testID}
        label={label}
        text={value.length ? value.map(String).join(", ") : null}
        placeholder={t("APP", "FILTER_CHOOSE")}
        missing={value.length === 0}
        onPress={() => setOpen(true)}
      />
      <Picker
        testID={`${testID}-picker`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        multiple
        options={options.map((o) => ({ value: o, label: o }))}
        value={value.map(String)}
        onSelect={(o: string) => onChange(toggleIn(value, o))}
        footer={
          <Button
            testID={`${testID}-done`}
            variant="primary"
            label={t("APP", "APPLY")}
            onPress={() => setOpen(false)}
          />
        }
      />
    </>
  );
}

/** How long the server search of a lookup picker waits for the typing to stop, ms. */
const LOOKUP_SEARCH_DEBOUNCE_MS = 300;

/**
 * A lookup field's target rows by label, several at once (their `extra_fields` as a second line);
 * a target past `LOOKUP_OPTIONS_LIMIT` rows is searched by label on the server.
 */
export function LookupPick({
  def,
  lookup,
  value,
  onChange,
  testID,
  label,
}: {
  def: FieldDef;
  lookup: LookupDef;
  value: readonly unknown[];
  onChange: (values: unknown[]) => void;
  testID: string;
  label: string;
}) {
  const { Picker, Button } = useNativeUiKit();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [needle, setNeedle] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setNeedle(typed.trim()), LOOKUP_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const all = useLookupOptions(lookup, "", { enabled: open });
  const searchable = (all.total ?? 0) > LOOKUP_OPTIONS_LIMIT;
  const found = useLookupOptions(lookup, needle, { enabled: open && searchable && needle !== "" });
  const shown = searchable && needle ? found : all;
  const labels = useLookupLabels(def, value);
  const raws = new Map(shown.options.map((o) => [o.key, o.raw]));
  const options: PickerOption<string>[] = shown.options.map((o) => {
    const extras = lookupExtras(o.row, lookup)?.split("\n").join(" · ");
    return { value: o.key, label: o.label, ...(extras ? { description: extras } : {}) };
  });
  return (
    <>
      <SelectButton
        testID={testID}
        label={label}
        text={value.length ? labels.join(", ") : null}
        placeholder={t("APP", "FILTER_CHOOSE")}
        missing={value.length === 0}
        onPress={() => setOpen(true)}
      />
      <Picker
        testID={`${testID}-picker`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        multiple
        options={options}
        value={value.map(keyString)}
        loading={shown.isLoading}
        {...(searchable ? { onSearch: setTyped, searchable: true } : { searchable: false })}
        onSelect={(key: string) => onChange(toggleIn(value, raws.get(key) ?? key))}
        footer={
          <Button
            testID={`${testID}-done`}
            variant="primary"
            label={t("APP", "APPLY")}
            onPress={() => setOpen(false)}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  // A segment keeps its label's width; when both do not fit side by side the second goes under
  // the first (never "matc / h").
  toggle: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 2,
    gap: 2,
    flexShrink: 1,
    maxWidth: "100%",
  },
  toggleItem: {
    flexShrink: 0,
    maxWidth: "100%",
    minHeight: MIN_TOUCH - 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleLabel: { fontSize: 14, textAlign: "center" },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
  },
  selectText: { flex: 1, fontSize: 15 },
  input: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    fontSize: 15,
  },
});
