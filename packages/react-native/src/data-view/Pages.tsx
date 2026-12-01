// The data view's two pages that are not renderers (React Native 16/19, spec 2026-11-30 §5.5): the
// Doc tab, the collection's README (`describe.docs[locale]`, falling back to English as the web
// does) drawn by `Markdown`; and the Source tab, the file a `source_yaml` collection is read from
// (`useUdcSource`): its path, modification time, line count, the parse error while the file does
// not parse (the server keeps serving the last good read), and the numbered lines in a monospaced
// view that scrolls both ways.
import { formatDateTime, useTimezone, useUdcSource } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { FileCode2Icon, TriangleAlertIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { Markdown } from "./Markdown.js";
import { ErrorState } from "./states.js";

/**
 * The collection's README as native text.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function DocTab({ markdown }: { markdown: string }) {
  const { colors: c } = useUdcTheme();
  return (
    <ScrollView
      testID="doc-scroll"
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.doc}
    >
      <Markdown testID="doc-tab" markdown={markdown} />
    </ScrollView>
  );
}

/** The lines of a source file as the Source tab numbers them (a final newline adds none). */
export function sourceLines(text: string): string[] {
  return text.replace(/\n$/, "").split("\n");
}

/**
 * The file a `source_yaml` collection is read from, as written.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function SourceTab({ collection }: { collection: string }) {
  const { Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const mono = fontFamilyOf(theme, "mono");
  const { t, intlLocale } = useI18n();
  const { timeZone } = useTimezone();
  const source = useUdcSource(collection);

  if (source.error) {
    return <ErrorState error={source.error} onRetry={() => void source.refetch()} />;
  }
  const data = source.data;
  const lines = data ? sourceLines(data.text) : [];
  const gutter = Math.max(2, String(lines.length).length) * 8 + 16;
  return (
    <View testID="source-tab" style={styles.source}>
      <View style={[styles.meta, { borderBottomColor: c.border }]}>
        <View style={styles.pathRow}>
          <FileCode2Icon size={14} color={c.mutedForeground} />
          {data ? (
            <Text
              testID="source-path"
              selectable
              numberOfLines={1}
              style={[styles.path, { color: c.foreground, fontFamily: mono }]}
            >
              {data.path}
            </Text>
          ) : (
            <Skeleton height={12} width={160} />
          )}
        </View>
        {data ? (
          <View style={styles.metaRow}>
            <Text testID="source-mtime" style={[styles.small, { color: c.mutedForeground }]}>
              {t("APP", "SOURCE_MODIFIED", {
                when: formatDateTime(data.mtime, intlLocale, timeZone),
              })}
            </Text>
            <Text
              testID="source-lines"
              style={[styles.small, styles.count, { color: c.mutedForeground }]}
            >
              {t("APP", "SOURCE_LINES", { count: lines.length })}
            </Text>
          </View>
        ) : null}
      </View>
      {data?.error ? (
        <View
          testID="source-error"
          style={[styles.error, { backgroundColor: c.semWarningBg, borderBottomColor: c.border }]}
        >
          <TriangleAlertIcon size={14} color={c.semWarning} />
          <View style={styles.errorBody}>
            <Text style={[styles.small, styles.errorTitle, { color: c.foreground }]}>
              {t("APP", "SOURCE_STALE")}
            </Text>
            <Text style={[styles.small, { color: c.mutedForeground, fontFamily: mono }]}>
              {data.error}
            </Text>
          </View>
        </View>
      ) : null}
      {data ? (
        <ScrollView
          testID="source-scroll"
          style={[styles.textScroll, { backgroundColor: c.muted }]}
          contentContainerStyle={styles.textScrollInner}
        >
          <ScrollView horizontal testID="source-hscroll" contentContainerStyle={styles.hInner}>
            <View testID="source-text">
              {lines.map((line, i) => (
                <View
                  // biome-ignore lint/suspicious/noArrayIndexKey: a line is its number
                  key={i}
                  style={styles.line}
                >
                  <Text
                    accessible={false}
                    style={[
                      styles.lineNo,
                      { width: gutter, color: c.mutedForeground, fontFamily: mono },
                    ]}
                  >
                    {i + 1}
                  </Text>
                  <Text
                    testID={`source-line-${i + 1}`}
                    selectable
                    style={[
                      styles.lineText,
                      {
                        color: line.trimStart().startsWith("#") ? c.mutedForeground : c.foreground,
                        fontFamily: mono,
                      },
                    ]}
                  >
                    {line || " "}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </ScrollView>
      ) : (
        <View style={styles.skeleton}>
          <Skeleton height={12} width="66%" />
          <Skeleton height={12} width="50%" />
          <Skeleton height={12} width="60%" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32 },
  source: { flex: 1, minHeight: 0 },
  meta: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pathRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  path: { fontSize: 13, fontWeight: "600", flexShrink: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
  small: { fontSize: 12 },
  count: { marginLeft: "auto", fontVariant: ["tabular-nums"] },
  error: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  errorBody: { flex: 1, gap: 2 },
  errorTitle: { fontWeight: "600" },
  textScroll: { flex: 1 },
  textScrollInner: { paddingVertical: 10 },
  hInner: { paddingRight: 16 },
  line: { flexDirection: "row" },
  lineNo: { fontSize: 12, lineHeight: 19, textAlign: "right", paddingRight: 12, opacity: 0.7 },
  lineText: { fontSize: 12, lineHeight: 19 },
  skeleton: { padding: 16, gap: 10 },
});
