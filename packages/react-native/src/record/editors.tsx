// One editor per field type (React Native 9/19, spec 2026-11-30 §5.3, §8.3), chosen by headless'
// `editorKind`: integer / decimal / year / rating → a numeric field; bool → a switch; date and
// datetime → the platform's pickers (a datetime's wall time in the chosen zone); enum → a
// picker; lookup and lookup_array → the lookup picker; anything else → text. An editor holds a
// draft (`RecordDraft`) and reports every change; reading it as a value is `recordPatch`'s.
// Exported for every surface that edits a row's fields: the record sheet, the calendar's event
// detail (12/19), the map's card (14/19).
import { type FieldDef, lookupOf } from "@jsudc/core";
import { editorKind, useTimezone } from "@jsudc/react/headless";
import { ChevronDownIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { isoText, parseIsoText } from "../kit/pickers.js";
import { MIN_TOUCH, type PickerOption } from "../kit/types.js";
import { LookupPicker } from "../lookup/LookupPicker.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { type RecordDraft, wallDate, wallDateIso } from "./model.js";

/** @experimental may change until `@jsudc/react-native` ships. */
export interface FieldEditorProps {
  field: string;
  def: FieldDef | undefined;
  /** The field's label, read by a screen reader (the list draws it above the editor). */
  label: string;
  draft: RecordDraft;
  onChange: (draft: RecordDraft) => void;
  disabled?: boolean;
  /** Focus the input, or open the picker, on mount (the sheet opened on this field). */
  autoFocus?: boolean;
  /** Default `editor-<field>`. */
  testID?: string;
}

const NUMERIC_KEYBOARD = new Set(["integer", "year"]);

/**
 * The editor of `def`'s type over a draft.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FieldEditor(props: FieldEditorProps) {
  const { field, def, label, draft, onChange, disabled = false, autoFocus = false } = props;
  const testID = props.testID ?? `editor-${field}`;
  const { TextField, Switch, DatePicker } = useNativeUiKit();
  const { timeZone } = useTimezone();
  const kind = editorKind(def);
  const lookup = lookupOf(def);

  if (kind === "lookup" && def && lookup) {
    return (
      <LookupPicker
        testID={testID}
        def={def}
        lookup={lookup}
        label={label}
        value={typeof draft === "object" ? draft.picked : null}
        multiple={def.type === "lookup_array"}
        clearable={def.required !== true}
        onChange={(picked) => onChange({ picked })}
        disabled={disabled}
        autoOpen={autoFocus}
      />
    );
  }
  if (kind === "checkbox") {
    return (
      <Switch
        testID={testID}
        label={label}
        value={draft === true}
        onValueChange={(v) => onChange(v)}
        disabled={disabled}
      />
    );
  }
  if (kind === "date") {
    const text = typeof draft === "string" ? draft : "";
    return (
      <DatePicker
        testID={testID}
        label={label}
        mode="date"
        value={parseIsoText(text.slice(0, 10), "date", null)}
        onChange={(d) => onChange(d ? isoText(d, "date") : "")}
        clearable={def?.required !== true}
        disabled={disabled}
      />
    );
  }
  if (kind === "datetime") {
    const stored = typeof draft === "object" ? draft.picked : draft;
    return (
      <DatePicker
        testID={testID}
        label={label}
        mode="datetime"
        value={wallDate(stored, timeZone)}
        onChange={(d) => onChange({ picked: d ? wallDateIso(d, timeZone) : null })}
        clearable={def?.required !== true}
        disabled={disabled}
      />
    );
  }
  if (kind === "select") {
    return (
      <EnumEditor
        testID={testID}
        label={label}
        values={def?.values ?? []}
        required={def?.required === true}
        value={typeof draft === "string" ? draft : ""}
        onChange={onChange}
        disabled={disabled}
        autoOpen={autoFocus}
      />
    );
  }
  const text = typeof draft === "string" ? draft : "";
  return (
    <TextField
      testID={testID}
      accessibilityLabel={label}
      value={text}
      onChangeText={(v) => onChange(v)}
      keyboardType={
        kind === "number"
          ? NUMERIC_KEYBOARD.has(def?.type ?? "")
            ? "numeric"
            : "decimal-pad"
          : "default"
      }
      multiline={kind === "text" && def?.type === "text"}
      editable={!disabled}
      autoFocus={autoFocus}
      clearable={kind === "text"}
    />
  );
}

/** An enum's editor: the value, and a picker of `values` (with "—" unless the field is required). */
function EnumEditor({
  label,
  values,
  required,
  value,
  onChange,
  disabled,
  autoOpen,
  testID,
}: {
  label: string;
  values: readonly string[];
  required: boolean;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  autoOpen: boolean;
  testID: string;
}) {
  const { Picker } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const [open, setOpen] = useState(autoOpen && !disabled);
  const options: PickerOption<string>[] = [
    ...(required ? [] : [{ value: "", label: "—" }]),
    ...values.map((v) => ({ value: v, label: v })),
  ];
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}: ${value}` : label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.select,
          {
            borderColor: c.input,
            backgroundColor: disabled ? c.muted : pressed ? c.hover : c.surface,
            borderRadius: theme.radius,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.selectText,
            {
              color: value ? c.foreground : c.mutedForeground,
              fontFamily: fontFamilyOf(theme, "sans"),
            },
          ]}
        >
          {value || "—"}
        </Text>
        <ChevronDownIcon size={16} color={c.mutedForeground} />
      </Pressable>
      <Picker
        testID={`${testID}-picker`}
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        options={options}
        value={value}
        onSelect={(v: string) => onChange(v)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  select: {
    minHeight: MIN_TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  selectText: { flex: 1, fontSize: 16 },
});
