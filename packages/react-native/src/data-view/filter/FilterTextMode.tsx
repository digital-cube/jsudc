// The builder's text mode on a phone (spec 2026-11-30 §5.6): the draft as text
// (`formatFilterText`), read back with `parseFilterText` as it is typed; what may come next at
// the caret (`filterTextSuggestions`) as chips a tap inserts; while the text does not read, the
// message, its position and the offending part marked.
import {
  type FilterTextField,
  type FilterTextResult,
  type FilterTextSuggestions,
  filterTextSuggestions,
} from "@jsudc/core";
import { filterTextMessage } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { type ComponentRef, useEffect, useMemo, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MIN_TOUCH } from "../../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../../theme/theme.js";

/** Suggestion chips shown at most (the web's sixteen). */
export const SUGGESTIONS_SHOWN = 16;

/** The suggestions at the caret. */
export function useSuggestions(
  text: string,
  caret: number,
  fields: readonly FilterTextField[],
): FilterTextSuggestions {
  return useMemo(
    () => filterTextSuggestions(text, Math.min(caret, text.length), fields),
    [text, caret, fields],
  );
}

/** The field, the error and the operator help (the chips are drawn above the footer). */
export function FilterTextMode({
  text,
  onText,
  onCaret,
  place,
  result,
}: {
  text: string;
  onText: (text: string) => void;
  onCaret: (caret: number) => void;
  /** A chip put text in: the caret goes to `caret` (a new `tick` each time). */
  place: { caret: number; tick: number };
  result: FilterTextResult;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const mono = fontFamilyOf(theme, "mono");
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  // A chip moved the caret: put the native one there once the text is in.
  const { caret, tick } = place;
  useEffect(() => {
    if (tick > 0)
      // A test renderer's input has no `setSelection`.
      (ref.current as { setSelection?: (a: number, b: number) => void } | null)?.setSelection?.(
        caret,
        caret,
      );
  }, [caret, tick]);
  const err = result.ok ? null : result.error;
  const code = [styles.code, { backgroundColor: c.muted, color: c.foreground, fontFamily: mono }];
  return (
    <View style={styles.root}>
      <TextInput
        ref={ref}
        testID="fb-text"
        accessibilityLabel={t("APP", "FILTER_TEXT_LABEL")}
        {...(err ? { accessibilityHint: filterTextMessage(t, err) } : {})}
        value={text}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        placeholder='subject contains "invoice" and (from ~ bank or not is_read)'
        placeholderTextColor={c.mutedForeground}
        selectionColor={c.primary}
        onChangeText={onText}
        onSelectionChange={(e) => onCaret(e.nativeEvent.selection.start)}
        style={[
          styles.input,
          {
            color: c.foreground,
            backgroundColor: c.surface,
            borderColor: err ? c.semDanger : c.input,
            borderRadius: theme.radius,
            fontFamily: mono,
          },
        ]}
      />
      {err ? (
        <View
          testID="fb-text-error"
          accessibilityRole="alert"
          accessibilityLabel={`${filterTextMessage(t, err)} · ${t("APP", "FILTER_POSITION", { n: err.pos + 1 })}`}
          style={[styles.error, { backgroundColor: c.semDangerBg, borderRadius: theme.radius }]}
        >
          <Text style={{ color: c.semDanger, fontSize: 14 }}>
            {filterTextMessage(t, err)}
            <Text style={{ opacity: 0.8 }}>
              {` · ${t("APP", "FILTER_POSITION", { n: err.pos + 1 })}`}
            </Text>
          </Text>
          <Text style={[styles.errorText, { color: c.mutedForeground, fontFamily: mono }]}>
            {err.pos >= text.length ? text : text.slice(0, err.pos)}
            <Text
              testID="fb-text-error-mark"
              style={{
                color: c.semDanger,
                backgroundColor: theme.dark ? c.background : c.surface,
                textDecorationLine: "underline",
                fontWeight: "700",
              }}
            >
              {err.pos >= text.length ? " " : text.slice(err.pos, Math.max(err.end, err.pos + 1))}
            </Text>
            {err.pos >= text.length ? "" : text.slice(Math.max(err.end, err.pos + 1))}
          </Text>
        </View>
      ) : null}
      <Text style={[styles.help, { color: c.mutedForeground }]}>
        {["and", "or", "not", "( )", "=", "!=", ">", "<", "contains", "~", "between a and b"].map(
          (w) => (
            <Text key={w}>
              <Text style={code}>{` ${w} `}</Text>{" "}
            </Text>
          ),
        )}
        {"\n"}
        {t("APP", "FILTER_TEXT_HELP")}
      </Text>
    </View>
  );
}

/** The chips of what may come next, docked above the keyboard; a tap inserts. */
export function SuggestionChips({
  items,
  onTake,
}: {
  items: readonly string[];
  onTake: (item: string) => void;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  if (items.length === 0) return null;
  return (
    <View
      testID="fb-sugg"
      style={[styles.sugg, { borderTopColor: c.border, backgroundColor: c.muted }]}
    >
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.suggRow}
        accessibilityLabel={t("APP", "FILTER_NEXT")}
      >
        {items.slice(0, SUGGESTIONS_SHOWN).map((x, i) => (
          <Pressable
            key={x}
            testID={`fb-sugg-${i}`}
            accessibilityRole="button"
            accessibilityLabel={x}
            onPress={() => onTake(x)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: i === 0 ? c.primary : pressed ? c.hover : c.surface,
                borderColor: i === 0 ? c.primary : c.border,
                borderRadius: theme.radius,
              },
            ]}
          >
            <Text
              style={{
                color: i === 0 ? c.primaryForeground : c.foreground,
                fontFamily: fontFamilyOf(theme, "mono"),
                fontSize: 14,
              }}
            >
              {x}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  input: {
    minHeight: 132,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  error: { padding: 10, gap: 6 },
  errorText: { fontSize: 13, lineHeight: 19 },
  help: { fontSize: 12, lineHeight: 22 },
  code: { fontSize: 12 },
  sugg: { borderTopWidth: StyleSheet.hairlineWidth },
  suggRow: { gap: 6, paddingHorizontal: 12, paddingVertical: 6, alignItems: "center" },
  chip: {
    minHeight: MIN_TOUCH - 8,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderWidth: 1,
  },
});
