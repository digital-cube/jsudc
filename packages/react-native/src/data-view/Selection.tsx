// Selection mode and the bulk actions of the data view (React Native 10/19, spec 2026-11-30 §5.2,
// §8.3). While rows are selected the view's header gives way to the selection header — Done, the
// count, and "All N" (every row that matches, by filter, where the web offers it; a source without
// a total shows no number) — and a bar above the footer carries the declared `bulk_actions`, with
// their icons and labels, `variant: destructive`, and the `when` eligibility said on a tap (a
// phone has no tooltip). They run through the executor of `@jsudc/react/headless`: the host's
// handler by `kind`, the built-in delete, a `set` through `mutate_many`, or the server action; by
// ids, or by the list's filter with `except_ids`. `useActionConfirm` is the executor's `confirm`
// drawn with the kit's `Dialog`.
import type { ActionDef, FilterNode } from "@jsudc/core";
import {
  type ActionConfirm,
  type ActionConfirmRequest,
  type ActionNotify,
  type BulkActionHandlers,
  bulkActionEligible,
  type RowSelection,
  useActionExecutor,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import type { ButtonVariant } from "../kit/types.js";
import { useActionIcon } from "../rows/RowActionParts.js";
import { isDestructiveAction } from "../rows/rowTap.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

/**
 * The executor's `confirm` as the kit's `Dialog`: `confirm(request)` shows it and settles with the
 * answer; `dialog` is the element to mount.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useActionConfirm(): { confirm: ActionConfirm; dialog: ReactNode } {
  const { Dialog } = useNativeUiKit();
  const [asking, setAsking] = useState<{
    request: ActionConfirmRequest;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const confirm = useCallback<ActionConfirm>(
    (request) =>
      new Promise<boolean>((resolve) => {
        setAsking({ request, resolve });
      }),
    [],
  );
  const answer = (ok: boolean) => {
    asking?.resolve(ok);
    setAsking(null);
  };
  const r = asking?.request;
  const dialog = r ? (
    <Dialog
      testID="action-confirm"
      open
      title={r.title}
      message={r.body}
      confirmLabel={r.confirmLabel}
      cancelLabel={r.cancelLabel}
      destructive={r.destructive || isDestructiveAction(r.def)}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  ) : null;
  return { confirm, dialog };
}

/** @experimental may change until `@jsudc/react-native` ships. */
export interface SelectionHeaderProps {
  selection: RowSelection;
  /** More rows match than are loaded: "All" selects every row that matches, by filter. */
  moreThanLoaded: boolean;
  /** The list's total; `null` when the source does not count. */
  total: number | null;
  /** `false` while the source answers the search: `mutate_many` by filter cannot carry it. */
  allMatching?: boolean | undefined;
}

/**
 * The header of selection mode: Done (select nothing, leave the mode), the count, and "All".
 * Android's back button leaves the mode too.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function SelectionHeader({
  selection,
  moreThanLoaded,
  total,
  allMatching = true,
}: SelectionHeaderProps) {
  const { Button } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, intlLocale } = useI18n();
  const kt = useKitT();
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);
  const { mode, count } = selection;
  const clear = selection.clear;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      clear();
      return true;
    });
    return () => sub.remove();
  }, [clear]);
  const countText =
    mode === "ids"
      ? t("APP", "SELECTED_COUNT", { count: fmt(count ?? 0) })
      : count === null
        ? t("APP", "SELECTED_ALL_MATCHING")
        : t("APP", "SELECTED_ALL_COUNT", { count: fmt(count) });

  // "All": every row that matches (by filter) when more match than are loaded and the filter can
  // name them; else every loaded row (they are all there is, or all the search allows).
  let all: { label: string; a11y: string; onPress: () => void } | null = null;
  if (mode === "ids") {
    if (moreThanLoaded && allMatching) {
      all = {
        label: total === null ? kt("ALL") : kt("ALL_COUNT", { count: fmt(total) }),
        a11y:
          total === null
            ? t("APP", "SELECT_ALL_MATCHING")
            : t("APP", "SELECT_ALL_MATCHING_COUNT", { count: fmt(total) }),
        onPress: selection.selectAllMatching,
      };
    } else if (selection.pageState !== "all") {
      all = {
        label: kt("ALL"),
        a11y: t("APP", "SELECT_PAGE"),
        onPress: () => selection.setPage(true),
      };
    }
  }
  return (
    <View testID="selection-header" style={[styles.header, { backgroundColor: c.selected }]}>
      <Button testID="selection-done" label={kt("DONE")} variant="ghost" onPress={clear} />
      <Text
        testID="bulk-count"
        accessibilityLiveRegion="polite"
        numberOfLines={1}
        style={[styles.count, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
      >
        {countText}
      </Text>
      {all ? (
        <Button
          testID="select-all-matching"
          label={all.label}
          accessibilityLabel={all.a11y}
          variant="ghost"
          onPress={all.onPress}
        />
      ) : null}
    </View>
  );
}

const VARIANT: Record<NonNullable<ActionDef["variant"]>, ButtonVariant> = {
  default: "primary",
  outline: "outline",
  destructive: "danger",
};

/** @experimental may change until `@jsudc/react-native` ships. */
export interface BulkBarProps {
  collection: string;
  /** The collection's i18n section (`TBL_<COLLECTION>`). */
  section: string;
  /** `view.bulk_actions`. */
  defs: readonly ActionDef[];
  selection: RowSelection;
  /** The list's filter, composed: what "all that match" sends. */
  filter: FilterNode | undefined;
  /** The view's own handlers (`UdcDataView actions`), before the provider's. */
  handlers?: BulkActionHandlers | undefined;
  confirm: ActionConfirm;
  notify: ActionNotify;
}

/**
 * The bar of bulk actions above the footer, one button per `view.bulk_actions` entry. A button
 * whose `when` does not hold for every selected row stays dimmed and says so on a tap.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function BulkBar({
  collection,
  section,
  defs,
  selection,
  filter,
  handlers,
  confirm,
  notify,
}: BulkBarProps) {
  const { Button } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const toast = useToast();
  const { t, tMaybe, intlLocale } = useI18n();
  const iconOf = useActionIcon();
  const executor = useActionExecutor({
    collection,
    section,
    t,
    tMaybe,
    intlLocale,
    handlers,
    confirm,
    notify,
  });
  const running = executor.running?.kind ?? null;
  // A second tap while the first run asks or runs is not a second run.
  const busy = useRef(false);
  const run = (def: ActionDef) => {
    if (busy.current) return;
    busy.current = true;
    void executor.runBulk(def, selection, filter).finally(() => {
      busy.current = false;
    });
  };
  if (defs.length === 0) return null;
  return (
    <View
      testID="bulk-bar"
      accessibilityRole="toolbar"
      accessibilityLabel={t("APP", "BULK_ACTIONS")}
      style={[styles.bar, { borderTopColor: c.border, backgroundColor: c.surfaceRaised }]}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.barInner}
      >
        {defs.map((def) => {
          const label = executor.label(def);
          const eligible = bulkActionEligible(def, selection);
          const icon = iconOf(def);
          const variant = def.variant
            ? VARIANT[def.variant]
            : def.kind === "delete"
              ? "danger"
              : "outline";
          return (
            <View key={def.kind} style={eligible ? null : styles.ineligible}>
              <Button
                testID={`bulk-action-${def.kind}`}
                label={label}
                accessibilityLabel={eligible ? label : `${label}, ${t("APP", "BULK_NOT_ELIGIBLE")}`}
                size="sm"
                variant={variant}
                {...(icon ? { icon } : {})}
                loading={running === def.kind}
                disabled={running !== null && running !== def.kind}
                onPress={() => {
                  if (!eligible) {
                    toast.show({ message: t("APP", "BULK_NOT_ELIGIBLE"), tone: "muted" });
                    return;
                  }
                  run(def);
                }}
              />
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
    minHeight: 52,
  },
  count: { flex: 1, fontSize: 16, fontWeight: "600", textAlign: "center" },
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  barInner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  ineligible: { opacity: 0.45 },
});
