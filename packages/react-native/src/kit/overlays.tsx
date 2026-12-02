import { CheckIcon } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useScreenInsets } from "../platform/insets.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { useNativeUiKit } from "./context.js";
import { UdcToastOutlet } from "./feedback.js";
import {
  type DialogProps,
  type MenuProps,
  MIN_TOUCH,
  type PickerOption,
  type PickerProps,
  type SheetProps,
} from "./types.js";

/** How far down a drag of the handle closes the sheet, in dp. */
export const SHEET_CLOSE_DRAG = 80;

/**
 * A bottom sheet on `Modal`: a backdrop that closes it, a drag handle (drag down to close), the
 * title, a scrolling body, a fixed footer, and keyboard avoidance.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  maxHeight = 0.85,
  footer,
  scrollRef,
  testID,
}: SheetProps) {
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  const { height } = useWindowDimensions();
  const insets = useScreenInsets();
  const [drag, setDrag] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
        onPanResponderMove: (_, g) => setDrag(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          setDrag(0);
          if (g.dy > SHEET_CLOSE_DRAG) close.current();
        },
        onPanResponderTerminate: () => setDrag(0),
      }),
    [],
  );
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      {...(Platform.OS === "ios" ? { presentationStyle: "overFullScreen" as const } : {})}
    >
      <KeyboardAvoidingView
        // A Modal is a window of its own: Android does not resize it for the keyboard, so the
        // sheet lifts itself on both platforms.
        behavior="padding"
        // The status bar stays clear: with the keyboard up the room left is less than
        // `maxHeight`, and the sheet shrinks (its body scrolls) instead of running under the top
        // (found on iOS, where the record sheet's first field sat under the Dynamic Island).
        style={[styles.sheetRoot, { paddingTop: insets.top + 8 }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("CLOSE")}
          onPress={onClose}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.dark ? "#000000a0" : "#00000059" },
          ]}
        />
        <View
          testID={testID}
          // On iOS this hides every sibling from VoiceOver and XCTest (Maestro): what the sheet
          // shows over itself, the toast outlet below, has to be inside it.
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: c.surfaceRaised,
              borderTopLeftRadius: theme.radius * 2,
              borderTopRightRadius: theme.radius * 2,
              maxHeight: height * maxHeight,
              transform: [{ translateY: drag }],
            },
          ]}
        >
          <View {...pan.panHandlers}>
            <Pressable
              // One id for every sheet's close control: on iOS, which has no back button, the
              // end-to-end flows close the sheet in front by it.
              testID="sheet-handle"
              accessibilityRole="button"
              accessibilityLabel={t("CLOSE")}
              accessibilityHint={t("DRAG_TO_CLOSE")}
              onPress={onClose}
              style={styles.handleArea}
            >
              <View style={[styles.handle, { backgroundColor: c.borderStrong }]} />
            </Pressable>
          </View>
          {title ? (
            <Text
              accessibilityRole="header"
              style={[
                styles.title,
                { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {title}
            </Text>
          ) : null}
          <View style={styles.sheetBodyBox}>
            <ScrollView
              ref={scrollRef}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetBody}
            >
              {children}
            </ScrollView>
            {/* The app's toasts are under this window: drawn again over the sheet. Inside the
                modal panel, so VoiceOver announces them and their Dismiss is reachable (on iOS
                a sibling of the panel is out of the accessibility tree); and over the body, at
                its bottom, not over the footer, whose Save and Cancel stay tappable. */}
            <UdcToastOutlet />
          </View>
          {footer ? (
            <View style={[styles.footer, { borderTopColor: c.border }]}>{footer}</View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** An action sheet: one row per item; a tap runs it and closes the menu. */
export function Menu({ open, onClose, title, items, testID }: MenuProps) {
  const { Sheet: KitSheet } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <KitSheet
      open={open}
      onClose={onClose}
      {...(title === undefined ? {} : { title })}
      {...(testID ? { testID } : {})}
    >
      <View accessibilityRole="menu">
        {items.map((item) => {
          const Icon = item.icon;
          const color = item.destructive ? c.semDanger : c.foreground;
          return (
            <Pressable
              key={item.key}
              testID={testID && `${testID}-${item.key}`}
              accessibilityRole="menuitem"
              accessibilityLabel={item.label}
              accessibilityState={{ disabled: Boolean(item.disabled) }}
              disabled={item.disabled}
              onPress={() => {
                onClose();
                item.onPress();
              }}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: pressed ? c.hover : "transparent",
                  opacity: item.disabled ? 0.5 : 1,
                },
              ]}
            >
              {Icon ? <Icon size={20} color={color} /> : null}
              <Text
                style={[styles.optionLabel, { color, fontFamily: fontFamilyOf(theme, "sans") }]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </KitSheet>
  );
}

/** A confirmation: title, message, Cancel and the confirm button. */
export function Dialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  onCancel,
  testID,
}: DialogProps) {
  const { Button } = useNativeUiKit();
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View
        // Modal for VoiceOver here, not on the card: the toast outlet below is the card's
        // sibling, and on iOS a modal view hides its siblings from the accessibility tree.
        accessibilityViewIsModal
        style={[styles.dialogRoot, { backgroundColor: theme.dark ? "#000000a0" : "#00000059" }]}
      >
        <View
          testID={testID}
          accessibilityRole="alert"
          accessibilityLabel={title}
          style={[
            styles.dialog,
            { backgroundColor: c.surfaceRaised, borderRadius: theme.radius * 1.5 },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[
              styles.title,
              styles.dialogTitle,
              { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
            ]}
          >
            {title}
          </Text>
          {message ? (
            <Text
              style={[
                styles.message,
                { color: c.mutedForeground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {message}
            </Text>
          ) : null}
          <View style={styles.dialogButtons}>
            <Button
              label={cancelLabel ?? t("CANCEL")}
              variant="ghost"
              onPress={onCancel}
              {...(testID ? { testID: `${testID}-cancel` } : {})}
            />
            <Button
              label={confirmLabel}
              variant={destructive ? "danger" : "primary"}
              onPress={onConfirm}
              {...(testID ? { testID: `${testID}-confirm` } : {})}
            />
          </View>
        </View>
        {/* The app's toasts are under this window, as for the Sheet: drawn again over the
            dialog (at the bottom of the screen, not on the card). */}
        <UdcToastOutlet />
      </View>
    </Modal>
  );
}

/** Folded for matching: lower case, accents off (`Čačak` matches `cacak`). */
export function foldText(text: string): string {
  let s = text.toLocaleLowerCase();
  try {
    s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  } catch {
    // An engine without `normalize`: match as typed.
  }
  return s.replace(/đ/g, "d");
}

/** A searchable list in a sheet: one value, or several with `multiple`. */
export function Picker<T>({
  open,
  onClose,
  title,
  options,
  value,
  multiple,
  onSelect,
  searchable,
  onSearch,
  loading,
  footer,
  testID,
}: PickerProps<T>) {
  const { Sheet: KitSheet, TextField, Spinner } = useNativeUiKit();
  const theme = useUdcTheme();
  const t = useKitT();
  const c = theme.colors;
  const [query, setQuery] = useState("");
  // Each opening starts with an empty search, as the web's pickers do.
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  const showSearch = searchable ?? (onSearch !== undefined || options.length > 8);
  const chosen = useMemo(() => {
    if (value === undefined || value === null) return new Set<T>();
    return new Set<T>(multiple && Array.isArray(value) ? (value as readonly T[]) : [value as T]);
  }, [value, multiple]);
  const shown = useMemo(() => {
    if (onSearch || query.trim() === "") return options;
    const q = foldText(query.trim());
    return options.filter(
      (o) =>
        foldText(o.label).includes(q) ||
        (o.description ? foldText(o.description).includes(q) : false),
    );
  }, [options, query, onSearch]);
  const pick = (o: PickerOption<T>) => {
    onSelect(o.value);
    if (!multiple) onClose();
  };
  return (
    <KitSheet
      open={open}
      onClose={onClose}
      title={title}
      {...(footer ? { footer } : {})}
      {...(testID ? { testID } : {})}
    >
      {showSearch ? (
        <TextField
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            onSearch?.(text);
          }}
          search
          clearable
          {...(testID ? { testID: `${testID}-search` } : {})}
        />
      ) : null}
      {loading ? <Spinner /> : null}
      <FlatList
        data={shown as PickerOption<T>[]}
        scrollEnabled={false}
        keyExtractor={(o, i) => `${String(o.value)}:${i}`}
        accessibilityRole={multiple ? undefined : "radiogroup"}
        ListEmptyComponent={
          loading ? undefined : (
            <Text style={[styles.empty, { color: c.mutedForeground }]}>{t("NO_MATCHES")}</Text>
          )
        }
        renderItem={({ item: o }) => {
          const on = chosen.has(o.value);
          const Icon = o.icon;
          return (
            <Pressable
              testID={testID && `${testID}-option-${String(o.value)}`}
              accessibilityRole={multiple ? "checkbox" : "radio"}
              accessibilityLabel={o.label}
              accessibilityState={{ checked: on, selected: on }}
              onPress={() => pick(o)}
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: pressed ? c.hover : "transparent" },
              ]}
            >
              {Icon ? <Icon size={20} color={c.foreground} /> : null}
              <View style={styles.optionText}>
                <Text
                  style={[
                    styles.optionLabel,
                    { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") },
                  ]}
                >
                  {o.label}
                </Text>
                {o.description ? (
                  <Text style={[styles.optionDescription, { color: c.mutedForeground }]}>
                    {o.description}
                  </Text>
                ) : null}
              </View>
              {on ? <CheckIcon size={20} color={c.primary} /> : null}
            </Pressable>
          );
        }}
      />
    </KitSheet>
  );
}

const styles = StyleSheet.create({
  sheetRoot: { flex: 1, justifyContent: "flex-end" },
  sheet: { paddingBottom: 24, overflow: "hidden", flexShrink: 1 },
  /** The ScrollView's own flex (it grows and shrinks), and the toasts' box over the body. */
  sheetBodyBox: { flexGrow: 1, flexShrink: 1 },
  handleArea: { alignItems: "center", justifyContent: "center", height: MIN_TOUCH },
  handle: { width: 40, height: 5, borderRadius: 3 },
  title: { fontSize: 18, fontWeight: "600", paddingHorizontal: 16, paddingBottom: 8 },
  sheetBody: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: MIN_TOUCH + 4,
    paddingHorizontal: 4,
  },
  optionText: { flex: 1 },
  optionLabel: { fontSize: 16 },
  optionDescription: { fontSize: 13 },
  empty: { paddingVertical: 16, textAlign: "center" },
  dialogRoot: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  dialog: { width: "100%", maxWidth: 420, paddingTop: 20, paddingBottom: 12 },
  dialogTitle: { paddingBottom: 4 },
  message: { fontSize: 15, paddingHorizontal: 16, paddingBottom: 12 },
  dialogButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
  },
});
