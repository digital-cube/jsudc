// The data view's states (spec 2026-11-30 §5.1): no rows (plain, or filtered with "Clear
// filters"), a failed load with Retry, signed out, a tab without a registered renderer, and the
// skeletons while the first page loads. The words are the web's (`APP.*`, a collection's own
// `TBL_<COLLECTION>.EMPTY_*` first).
import { isUnauthenticated } from "@jsudc/core";
import { useI18n } from "@jsudc/react/i18n";
import {
  LogInIcon,
  RotateCwIcon,
  SearchXIcon,
  Table2Icon,
  TriangleAlertIcon,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { toneColors } from "../kit/styles.js";
import type { NativeIcon } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

function Panel({
  icon: Icon,
  title,
  body,
  action,
  testID,
  tone = "muted",
  mono = false,
}: {
  icon: NativeIcon;
  title: string;
  body?: string | null | undefined;
  action?: ReactNode;
  testID: string;
  tone?: "muted" | "danger";
  mono?: boolean;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const danger = toneColors(theme, "danger");
  return (
    <View testID={testID} style={styles.panel}>
      <View
        style={[
          styles.badge,
          { borderRadius: theme.radius * 1.5 },
          tone === "danger"
            ? { backgroundColor: danger.bg }
            : { backgroundColor: c.muted, borderColor: c.border, borderWidth: 1 },
        ]}
      >
        <Icon size={20} color={tone === "danger" ? danger.fg : c.mutedForeground} />
      </View>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
      >
        {title}
      </Text>
      {body ? (
        <Text
          style={[
            styles.body,
            {
              color: c.mutedForeground,
              fontFamily: fontFamilyOf(theme, mono ? "mono" : "sans"),
            },
            mono ? styles.mono : null,
          ]}
        >
          {body}
        </Text>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/**
 * No rows: "Clear filters" when the user filtered.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function EmptyState({
  filtered,
  onClear,
  body,
  collection,
}: {
  filtered: boolean;
  onClear: () => void;
  /** Replaces the default text (a view's `empty_label`). */
  body?: string | undefined;
  /** The collection whose `TBL_<COLLECTION>` section is asked first. */
  collection?: string | undefined;
}) {
  const { Button } = useNativeUiKit();
  const { t, tMaybe } = useI18n();
  const term = (key: string) =>
    (collection ? tMaybe(`TBL_${collection.toUpperCase()}`, key) : null) ?? t("APP", key);
  return filtered ? (
    <Panel
      testID="empty-filtered"
      icon={SearchXIcon}
      title={term("EMPTY_TITLE")}
      body={body ?? term("EMPTY_BODY")}
      action={
        <Button
          testID="empty-clear-filters"
          size="sm"
          label={t("APP", "CLEAR_FILTERS")}
          onPress={onClear}
        />
      }
    />
  ) : (
    <Panel
      testID="empty"
      icon={Table2Icon}
      title={term("EMPTY_TITLE")}
      body={body ?? term("EMPTY_PLAIN")}
    />
  );
}

/**
 * A failed load: "signed out" when the session is gone (no Retry, it would be refused again),
 * else the message and Retry.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { Button } = useNativeUiKit();
  const { t } = useI18n();
  if (isUnauthenticated(error)) {
    return (
      <Panel
        testID="signed-out"
        icon={LogInIcon}
        title={t("APP", "SIGNED_OUT_TITLE")}
        body={t("APP", "SIGNED_OUT_BODY")}
      />
    );
  }
  return (
    <Panel
      testID="load-error"
      tone="danger"
      icon={TriangleAlertIcon}
      title={t("APP", "ERROR_TITLE")}
      body={error.message}
      mono
      action={
        <Button
          testID="retry"
          size="sm"
          icon={RotateCwIcon}
          label={t("APP", "RETRY")}
          onPress={onRetry}
        />
      }
    />
  );
}

/**
 * A tab whose renderer the host did not register: a setup error, not missing data.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function NoRendererState({ name }: { name: string }) {
  const { t } = useI18n();
  return (
    <Panel
      testID="no-renderer"
      icon={Table2Icon}
      title={t("APP", "NO_RENDERER_TITLE", { name })}
      body={t("APP", "NO_RENDERER_BODY")}
    />
  );
}

/**
 * Placeholder lines while describe loads.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function ListSkeleton({ lines = 8 }: { lines?: number }) {
  const { Skeleton } = useNativeUiKit();
  return (
    <View testID="data-view-skeleton" style={styles.skeleton}>
      {Array.from({ length: lines }, (_, i) => `line-${i}`).map((id, i) => (
        <Skeleton
          key={id}
          height={i === 0 ? 40 : 22}
          width={i === 0 ? "100%" : `${60 + ((i * 17) % 40)}%`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 56 },
  badge: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontSize: 15, fontWeight: "600", textAlign: "center" },
  body: { marginTop: 4, fontSize: 13, textAlign: "center", maxWidth: 320 },
  mono: { fontSize: 12 },
  action: { marginTop: 16 },
  skeleton: { padding: 16, gap: 12 },
});
