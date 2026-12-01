// The lookup picker (React Native 9/19, spec 2026-11-30 §5.3, §8.3): the editor of a lookup
// and a lookup_array field. A field shows the picked labels; a tap opens a searchable sheet over
// the target's rows (headless' `useLookupOptions`: the first 50 by label, searched on the server
// by `label_field` once the target has more), with the target's `extra_fields` as each option's
// second line. One value is picked and the sheet closes; an array toggles values (appended in the
// order picked, as the web's combobox does) until "Done". Picked values stay listed at the top
// while a search hides them, so they can be taken out.
import type { FieldDef, LookupDef } from "@jsudc/core";
import {
  keyString,
  LOOKUP_OPTIONS_LIMIT,
  lookupExtras,
  useLookupLabels,
  useLookupOptions,
  valueKeys,
} from "@jsudc/react/headless";
import { ChevronDownIcon, XIcon } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH, type PickerOption } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

/** How long the picker waits after the last keystroke before it searches the server, ms. */
export const LOOKUP_PICKER_DEBOUNCE_MS = 300;

/** @experimental may change until `@jsudc/react-native` ships. */
export interface LookupPickerProps {
  def: FieldDef;
  lookup: LookupDef;
  /** The stored value: one key, or an array of keys with `multiple`. */
  value: unknown;
  onChange: (value: unknown) => void;
  /** Several values (a `lookup_array`). */
  multiple?: boolean;
  /** The field's label: the button's accessibility label and the sheet's title. */
  label: string;
  disabled?: boolean;
  /** Open the sheet on mount (the record sheet opened on this field). */
  autoOpen?: boolean;
  /** Offer clearing a single value. Default `true`. */
  clearable?: boolean;
  /** The button; the sheet is `${testID}-picker`, its options `${testID}-picker-option-<key>`. */
  testID?: string;
}

const asList = (value: unknown): unknown[] =>
  Array.isArray(value)
    ? value
    : value === null || value === undefined || value === ""
      ? []
      : [value];

/**
 * A lookup's editor: the picked labels, and the searchable sheet over the target's rows.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function LookupPicker({
  def,
  lookup,
  value,
  onChange,
  multiple = false,
  label,
  disabled = false,
  autoOpen = false,
  clearable = true,
  testID = "lookup-picker",
}: LookupPickerProps) {
  const { Picker, Button } = useNativeUiKit();
  const kt = useKitT();
  const theme = useUdcTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(autoOpen && !disabled);
  const [typed, setTyped] = useState("");
  const [needle, setNeedle] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setNeedle(typed.trim()), LOOKUP_PICKER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    if (!open) {
      setTyped("");
      setNeedle("");
    }
  }, [open]);

  const picked = asList(value);
  const pickedKeys = valueKeys(picked);
  const labels = useLookupLabels(def, picked);
  const all = useLookupOptions(lookup, "", { enabled: open });
  const remote = (all.total ?? 0) > LOOKUP_OPTIONS_LIMIT;
  const found = useLookupOptions(lookup, needle, { enabled: open && remote && needle !== "" });
  const shown = remote && needle ? found : all;

  const raws = useMemo(() => {
    const m = new Map<string, unknown>();
    for (const o of shown.options) m.set(o.key, o.raw);
    for (const r of picked) m.set(keyString(r), r);
    return m;
  }, [shown.options, picked]);
  const options: PickerOption<string>[] = useMemo(() => {
    const listed = new Set(shown.options.map((o) => o.key));
    // The picked values a search (or the first 50) left out, first, so they can be unpicked.
    const missing: PickerOption<string>[] = pickedKeys
      .map((k, i) => ({ k, label: labels[i] ?? k }))
      .filter(({ k }) => !listed.has(k))
      .map(({ k, label: l }) => ({ value: k, label: l }));
    const rest = shown.options.map((o) => {
      const extras = lookupExtras(o.row, lookup)?.split("\n").join(" · ");
      return { value: o.key, label: o.label, ...(extras ? { description: extras } : {}) };
    });
    return [...missing, ...rest];
  }, [shown.options, pickedKeys, labels, lookup]);

  const select = (key: string) => {
    const raw = raws.get(key) ?? key;
    if (!multiple) return onChange(raw);
    const at = pickedKeys.indexOf(key);
    onChange(at >= 0 ? picked.filter((_, i) => i !== at) : [...picked, raw]);
  };
  const text = labels.length ? labels.join(", ") : null;
  const sans = fontFamilyOf(theme, "sans");

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={text ? `${label}: ${text}` : label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          {
            borderColor: c.input,
            backgroundColor: disabled ? c.muted : pressed ? c.hover : c.surface,
            borderRadius: theme.radius,
          },
        ]}
      >
        {multiple && picked.length ? (
          <View style={styles.chips}>
            {pickedKeys.map((k, i) => (
              <View
                key={k}
                testID={`${testID}-picked-${k}`}
                style={[styles.chip, { backgroundColor: c.muted, borderRadius: theme.radius }]}
              >
                <Text numberOfLines={1} style={[styles.chipText, { color: c.foreground }]}>
                  {labels[i] ?? k}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text
            numberOfLines={1}
            style={[
              styles.text,
              { color: text ? c.foreground : c.mutedForeground, fontFamily: sans },
            ]}
          >
            {text ?? "—"}
          </Text>
        )}
        <ChevronDownIcon size={16} color={c.mutedForeground} />
      </Pressable>
      <Picker
        testID={`${testID}-picker`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        multiple={multiple}
        options={options}
        value={multiple ? pickedKeys : (pickedKeys[0] ?? null)}
        loading={shown.isLoading}
        searchable
        {...(remote ? { onSearch: setTyped } : {})}
        onSelect={select}
        footer={
          multiple ? (
            <Button
              testID={`${testID}-done`}
              variant="primary"
              label={kt("DONE")}
              onPress={() => setOpen(false)}
            />
          ) : clearable && picked.length ? (
            <Button
              testID={`${testID}-clear`}
              variant="ghost"
              icon={XIcon}
              label={kt("CLEAR")}
              onPress={() => {
                onChange(null);
                setOpen(false);
              }}
            />
          ) : undefined
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: MIN_TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  text: { flex: 1, fontSize: 16 },
  chips: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 8, paddingVertical: 4, maxWidth: "100%" },
  chipText: { fontSize: 14 },
});
