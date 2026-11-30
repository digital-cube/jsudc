import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { buttonColors } from "./styles.js";
import { type ButtonProps, type IconButtonProps, MIN_TOUCH } from "./types.js";

/** A labelled button: `primary`, `outline` (default), `ghost` or `danger`. */
export function Button({
  label,
  onPress,
  variant = "outline",
  size = "md",
  icon: Icon,
  disabled = false,
  loading = false,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const theme = useUdcTheme();
  const inert = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inert, busy: loading }}
      disabled={inert}
      onPress={onPress}
      style={styles.target}
    >
      {({ pressed }) => {
        const c = buttonColors(theme, variant, pressed);
        return (
          <View
            style={[
              styles.body,
              size === "sm" ? styles.sm : styles.md,
              {
                backgroundColor: c.bg,
                borderColor: c.border,
                borderRadius: theme.radius,
                opacity: inert && !loading ? 0.5 : pressed && variant === "primary" ? 0.85 : 1,
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={c.fg} />
            ) : Icon ? (
              <Icon size={size === "sm" ? 14 : 16} color={c.fg} />
            ) : null}
            <Text
              style={[
                styles.label,
                size === "sm" && styles.smLabel,
                { color: c.fg, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        );
      }}
    </Pressable>
  );
}

/** A square icon button; `label` is what a screen reader says. */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  variant = "ghost",
  disabled = false,
  selected,
  testID,
}: IconButtonProps) {
  const theme = useUdcTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={styles.iconTarget}
    >
      {({ pressed }) => {
        const c = buttonColors(theme, variant, pressed);
        return (
          <View
            style={[
              styles.iconBody,
              {
                backgroundColor: selected ? theme.colors.selected : c.bg,
                borderColor: c.border,
                borderRadius: theme.radius,
                opacity: disabled ? 0.5 : 1,
              },
            ]}
          >
            <Icon size={20} color={selected ? theme.colors.primary : c.fg} />
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: MIN_TOUCH, justifyContent: "center" },
  body: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  md: { minHeight: MIN_TOUCH, paddingHorizontal: 16 },
  sm: { minHeight: 32, paddingHorizontal: 12 },
  label: { fontSize: 15, fontWeight: "600" },
  smLabel: { fontSize: 13 },
  iconTarget: {
    minWidth: MIN_TOUCH,
    minHeight: MIN_TOUCH,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBody: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
});
