import { CheckIcon, MinusIcon, SearchIcon, XIcon } from "lucide-react-native";
import {
  Pressable,
  Switch as RNSwitch,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { slopTo44, toneColors } from "./styles.js";
import {
  type CheckboxProps,
  type ChipProps,
  MIN_TOUCH,
  type SegmentedProps,
  type SwitchProps,
  type TextFieldProps,
} from "./types.js";

/** A text input with an optional label, error, clear button and search look. */
export function TextField({
  value,
  onChangeText,
  label,
  accessibilityLabel,
  placeholder,
  error,
  keyboardType = "default",
  secureTextEntry,
  multiline,
  autoFocus,
  autoCapitalize,
  autoCorrect,
  mono,
  editable = true,
  clearable,
  search,
  onSubmitEditing,
  onBlur,
  testID,
}: TextFieldProps) {
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  const invalid = Boolean(error);
  return (
    <View style={styles.field}>
      {label ? (
        <Text
          style={[styles.fieldLabel, { color: c.mutedForeground }]}
          nativeID={testID && `${testID}-label`}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            borderColor: invalid ? c.semDanger : c.input,
            backgroundColor: editable ? c.surface : c.muted,
            borderRadius: theme.radius,
          },
        ]}
      >
        {search ? <SearchIcon size={16} color={c.mutedForeground} /> : null}
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={
            label ?? accessibilityLabel ?? placeholder ?? (search ? t("SEARCH") : undefined)
          }
          accessibilityState={{ disabled: !editable }}
          {...(invalid ? { accessibilityHint: error ?? undefined } : {})}
          placeholder={placeholder ?? (search ? t("SEARCH") : undefined)}
          placeholderTextColor={c.mutedForeground}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          autoFocus={autoFocus}
          {...(autoCapitalize ? { autoCapitalize } : {})}
          {...(autoCorrect === undefined ? {} : { autoCorrect, spellCheck: autoCorrect })}
          editable={editable}
          returnKeyType={search ? "search" : "done"}
          onSubmitEditing={onSubmitEditing}
          onBlur={onBlur}
          selectionColor={c.primary}
          style={[
            styles.input,
            multiline && styles.multiline,
            {
              color: editable ? c.foreground : c.mutedForeground,
              fontFamily: fontFamilyOf(theme, mono ? "mono" : "sans"),
            },
          ]}
        />
        {clearable && value !== "" && editable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("CLEAR")}
            onPress={() => onChangeText("")}
            style={styles.clear}
          >
            <XIcon size={16} color={c.mutedForeground} />
          </Pressable>
        ) : null}
      </View>
      {invalid ? (
        <Text
          accessibilityRole="alert"
          {...(testID ? { testID: `${testID}-error` } : {})}
          style={[styles.error, { color: c.semDanger }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A labelled switch row: the whole row toggles it. */
export function Switch({ value, onValueChange, label, disabled = false, testID }: SwitchProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, { opacity: disabled ? 0.5 : 1 }]}
    >
      <Text
        style={[styles.rowLabel, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
      >
        {label}
      </Text>
      <RNSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        trackColor={{ false: c.borderStrong, true: c.primary }}
        thumbColor={c.surface}
        ios_backgroundColor={c.borderStrong}
      />
    </Pressable>
  );
}

/** A checkbox with its label; `mixed` draws a dash. */
export function Checkbox({
  checked,
  onChange,
  label,
  hideLabel,
  disabled = false,
  testID,
}: CheckboxProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const on = checked !== false;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(checked !== true)}
      style={[
        styles.row,
        styles.checkRow,
        hideLabel && styles.checkBare,
        { opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: on ? c.primary : c.borderStrong,
            backgroundColor: on ? c.primary : c.surface,
            borderRadius: Math.min(theme.radius / 2, 6),
          },
        ]}
      >
        {checked === "mixed" ? (
          <MinusIcon size={14} color={c.primaryForeground} />
        ) : checked ? (
          <CheckIcon size={14} color={c.primaryForeground} />
        ) : null}
      </View>
      {hideLabel ? null : (
        <Text
          style={[
            styles.rowLabel,
            { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** One choice of a few, side by side (paging mode, scheme, renderer tabs). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  testID,
  onDisabledPress,
  scrollable = false,
}: SegmentedProps<T>) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const group = (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.segmented,
        { backgroundColor: c.muted, borderRadius: theme.radius },
        scrollable ? styles.segmentedScroll : null,
      ]}
    >
      {options.map((o) => {
        const on = o.value === value;
        const off = o.disabled === true;
        const Icon = o.icon;
        const color = on ? c.foreground : c.mutedForeground;
        return (
          <Pressable
            key={o.value}
            testID={testID && `${testID}-${o.value}`}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, selected: on, disabled: off }}
            onPress={() => (off ? onDisabledPress?.(o.value) : onChange(o.value))}
            style={[
              styles.segment,
              scrollable ? styles.segmentScroll : null,
              on && { backgroundColor: c.surface, borderRadius: Math.max(theme.radius - 2, 0) },
              off ? styles.segmentOff : null,
            ]}
          >
            {Icon ? <Icon size={16} color={color} /> : null}
            <Text
              numberOfLines={1}
              style={[styles.segmentLabel, { color, fontFamily: fontFamilyOf(theme, "sans") }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  if (!scrollable) return group;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.segmentedScrollBox}
    >
      {group}
    </ScrollView>
  );
}

/** A filter or value chip: selectable, toned, removable. */
export function Chip({
  label,
  selected,
  tone,
  icon: Icon,
  onPress,
  onRemove,
  removeLabel,
  testID,
}: ChipProps) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const toned = tone ? toneColors(theme, tone) : null;
  const fg = selected ? c.primary : (toned?.fg ?? c.foreground);
  const bg = selected ? c.selected : (toned?.bg ?? c.muted);
  const body = (
    <>
      {Icon ? <Icon size={14} color={fg} /> : null}
      <Text
        numberOfLines={1}
        style={[styles.chipLabel, { color: fg, fontFamily: fontFamilyOf(theme, "sans") }]}
      >
        {label}
      </Text>
    </>
  );
  return (
    <View
      testID={onPress ? undefined : testID}
      style={[styles.chip, { backgroundColor: bg, borderColor: selected ? c.primary : bg }]}
    >
      {onPress ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: Boolean(selected) }}
          onPress={onPress}
          hitSlop={slopTo44(CHIP_INNER)}
          style={styles.chipMain}
        >
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={label} style={styles.chipMain}>
          {body}
        </View>
      )}
      {onRemove ? (
        <Pressable
          testID={testID && `${testID}-remove`}
          accessibilityRole="button"
          accessibilityLabel={removeLabel ?? label}
          onPress={onRemove}
          hitSlop={slopTo44(CHIP_INNER, CHIP_REMOVE_WIDTH)}
          style={styles.chipRemove}
        >
          <XIcon size={14} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A chip's drawn height; its touch target reaches 44 dp through `hitSlop`. */
export const CHIP_HEIGHT = 32;
/** Inside the chip's 1 dp border. */
const CHIP_INNER = CHIP_HEIGHT - 2;
const CHIP_REMOVE_WIDTH = 28;

const styles = StyleSheet.create({
  field: { gap: 4 },
  fieldLabel: { fontSize: 13, fontWeight: "500" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  clear: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    marginRight: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: MIN_TOUCH,
  },
  rowLabel: { fontSize: 16, flexShrink: 1 },
  checkRow: { justifyContent: "flex-start" },
  checkBare: { minWidth: MIN_TOUCH, justifyContent: "center" },
  box: { width: 22, height: 22, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  segmented: { flexDirection: "row", padding: 2, gap: 2 },
  segment: {
    flex: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: MIN_TOUCH,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  segmentLabel: { fontSize: 14, fontWeight: "500" },
  segmentedScroll: { alignSelf: "flex-start" },
  segmentedScrollBox: { flexGrow: 1 },
  segmentScroll: { flex: 0, flexGrow: 1, minWidth: 88 },
  segmentOff: { opacity: 0.45 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    height: CHIP_HEIGHT,
    borderRadius: CHIP_HEIGHT / 2,
    borderWidth: 1,
  },
  chipMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: CHIP_INNER,
    paddingHorizontal: 12,
  },
  chipLabel: { fontSize: 14, maxWidth: 220 },
  chipRemove: {
    height: CHIP_INNER,
    width: CHIP_REMOVE_WIDTH,
    marginLeft: -6,
    alignItems: "center",
    justifyContent: "center",
  },
});
