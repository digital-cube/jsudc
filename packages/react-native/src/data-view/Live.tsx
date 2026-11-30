// The data view's live state on a phone (spec 2026-11-30 §5.5, §7.2): the dot in the header that
// says whether the change feed carries the collection (live / reconnecting / down), and the
// freshness pill of a source that serves a fetched copy ("updated 12 s ago", the stale pill). A
// phone has no tooltips: what the web's tooltip says is a toast on the dot and a sheet on the pill.
import type { SourceInfo } from "@jsudc/core";
import {
  ageText,
  ttlText,
  type UdcChangeFeedStatus,
  useTimezone,
  zonedFormat,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { CloudOffIcon, RefreshCwIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { toneFill } from "../cells/tone.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import { MIN_TOUCH } from "../kit/types.js";
import { useUdcTheme } from "../theme/theme.js";

/** How often "updated … ago" is redrawn, ms (the web's). */
export const FRESHNESS_TICK_MS = 5000;

/**
 * The change feed's state for the header: green "live" while the stream carries the collection,
 * amber "reconnecting" while it is reopened or cannot stream (the view polls meanwhile), red
 * "offline" when the server refused it. Nothing while there is no feed or it is still connecting.
 * A tap says what the state means.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function LiveDot({ status }: { status: UdcChangeFeedStatus }) {
  const theme = useUdcTheme();
  const { t } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  if (status !== "live" && status !== "reconnecting" && status !== "down") return null;
  const tone = status === "live" ? "success" : status === "reconnecting" ? "warning" : "danger";
  const { fg, bg } = toneFill(theme, tone);
  const label =
    status === "live"
      ? t("APP", "FEED_LIVE")
      : status === "reconnecting"
        ? t("APP", "FEED_RECONNECTING")
        : kt("FEED_DOWN");
  const hint =
    status === "live"
      ? t("APP", "FEED_LIVE_HINT")
      : status === "reconnecting"
        ? t("APP", "FEED_RECONNECTING_HINT")
        : kt("FEED_DOWN_HINT");
  return (
    <Pressable
      testID="feed-status"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityValue={{ text: status }}
      hitSlop={8}
      onPress={() => toast.show({ message: hint, tone: "muted" })}
      style={styles.dotTarget}
    >
      <View style={[styles.dotPill, { backgroundColor: bg }]}>
        <View style={[styles.dot, { backgroundColor: fg }]} />
        <Text testID={`feed-status-${status}`} style={[styles.dotText, { color: fg }]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * For a source that serves a fetched copy (`http_api`): how old the copy is, ticking, and the
 * stale pill when the last refresh failed. A tap opens what the web's tooltip says: when it was
 * fetched (in the chosen zone), the credential the server uses upstream and how long the server
 * keeps a copy (`describe.source`), and why a stale copy is shown. Nothing for a live source.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FreshnessPill({
  fetchedAt,
  stale,
  source,
}: {
  fetchedAt: string | null;
  stale: boolean;
  source?: SourceInfo | undefined;
}) {
  const { Chip, Sheet } = useNativeUiKit();
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const { timeZone } = useTimezone();
  const theme = useUdcTheme();
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!fetchedAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), FRESHNESS_TICK_MS);
    return () => clearInterval(id);
  }, [fetchedAt]);
  if (!fetchedAt) return null;
  const when = zonedFormat(intlLocale, timeZone, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(Date.parse(fetchedAt));
  const lines: { id: string; text: string }[] = [
    { id: "freshness-fetched", text: t("APP", "FRESH_FETCHED", { when }) },
  ];
  if (source?.auth) {
    lines.push({
      id: "freshness-auth",
      text: t("APP", "FRESH_AUTH", {
        auth: t("APP", source.auth === "oauth2" ? "AUTH_OAUTH2" : "AUTH_ANONYMOUS"),
      }),
    });
  }
  if (source?.cache_ttl_ms !== undefined) {
    lines.push({
      id: "freshness-cache",
      text:
        source.cache_ttl_ms > 0
          ? t("APP", "FRESH_CACHE", { ttl: ttlText(source.cache_ttl_ms, intlLocale) })
          : t("APP", "FRESH_NO_CACHE"),
    });
  }
  if (stale) lines.push({ id: "freshness-stale", text: t("APP", "STALE_HINT") });
  return (
    <>
      {stale ? (
        <Chip
          testID="stale-pill"
          icon={CloudOffIcon}
          tone="warning"
          label={t("APP", "STALE")}
          onPress={() => setOpen(true)}
        />
      ) : null}
      <Chip
        testID="updated-ago"
        icon={RefreshCwIcon}
        label={t("APP", "UPDATED_AGO", { age: ageText(fetchedAt, now, intlLocale) })}
        onPress={() => setOpen(true)}
      />
      <Sheet
        testID="freshness-detail"
        open={open}
        onClose={() => setOpen(false)}
        title={kt("FRESHNESS")}
      >
        <View style={styles.lines}>
          {lines.map((l) => (
            <Text
              key={l.id}
              testID={l.id}
              style={[
                styles.line,
                {
                  color:
                    l.id === "freshness-stale"
                      ? toneFill(theme, "warning").fg
                      : theme.colors.foreground,
                },
              ]}
            >
              {l.text}
            </Text>
          ))}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  dotTarget: { minHeight: MIN_TOUCH, justifyContent: "center" },
  dotPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotText: { fontSize: 12, fontWeight: "600" },
  lines: { gap: 10, paddingBottom: 8 },
  line: { fontSize: 15, lineHeight: 21 },
});
