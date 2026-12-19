// The pager of `pages` mode (spec 2026-11-30 §5.1): first, prev, a page window, next, last, and
// "Page N of M" — the web's `Pager` over headless' `pageWindow`. `total: null` (a source that does
// not count) offers the pages seen so far and the next one while the page is full.
import { pageWindow, type ResolvedPagerOptions, resolvePagerOptions } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import type { NativeIcon } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

export interface PagerProps {
  page: number;
  limit: number;
  total: number | null;
  /** Rows on the current page; read only when `total` is `null`. */
  shown?: number;
  onPage: (page: number) => void;
  /**
   * The view's `chrome.pager`, resolved (0.22.0): `window`, `ends` and `status` are honoured;
   * `perPage` has nothing to hide here, `current` and `navLabels` are web-only.
   */
  options?: ResolvedPagerOptions;
}

const DEFAULTS = resolvePagerOptions(undefined);

/**
 * Page navigation for `pages` mode.
 */
export function Pager({ page, limit, total, shown = 0, onPage, options = DEFAULTS }: PagerProps) {
  const { IconButton } = useNativeUiKit();
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const counted = total !== null;
  const hasMore = !counted && shown >= limit;
  const pages = counted ? Math.max(1, Math.ceil(total / limit)) : hasMore ? page + 1 : page;
  const nav = (label: string, target: number, disabled: boolean, icon: NativeIcon, id: string) => (
    <IconButton
      testID={`pager-${id}`}
      icon={icon}
      label={label}
      variant="ghost"
      disabled={disabled}
      onPress={() => onPage(target)}
    />
  );
  return (
    <View
      testID="pager"
      accessibilityRole="toolbar"
      accessibilityLabel={t("APP", "PAGING")}
      style={styles.pager}
    >
      <View style={styles.row}>
        {options.ends ? nav(t("APP", "PAGE_FIRST"), 1, page <= 1, ChevronsLeftIcon, "first") : null}
        {nav(t("APP", "PAGE_PREV"), page - 1, page <= 1, ChevronLeftIcon, "prev")}
        {pageWindow(page, pages, options.window).map((p, i) =>
          p === null ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: gaps have no identity
            <Text key={`gap-${i}`} style={[styles.gap, { color: c.mutedForeground }]}>
              …
            </Text>
          ) : (
            <Pressable
              key={p}
              testID={`pager-page-${p}`}
              accessibilityRole="button"
              accessibilityLabel={String(p)}
              accessibilityState={{ selected: p === page }}
              onPress={() => onPage(p)}
              hitSlop={{ top: 6, bottom: 6, left: 0, right: 0 }}
              style={[
                styles.page,
                { borderRadius: theme.radius },
                p === page ? { backgroundColor: c.primary } : null,
              ]}
            >
              <Text
                style={[
                  styles.pageText,
                  {
                    color: p === page ? c.primaryForeground : c.foreground,
                    fontFamily: fontFamilyOf(theme, "sans"),
                  },
                ]}
              >
                {p}
              </Text>
            </Pressable>
          ),
        )}
        {nav(t("APP", "PAGE_NEXT"), page + 1, page >= pages, ChevronRightIcon, "next")}
        {options.ends && counted
          ? nav(t("APP", "PAGE_LAST"), pages, page >= pages, ChevronsRightIcon, "last")
          : null}
      </View>
      {options.status ? (
        <Text testID="pager-status" style={[styles.status, { color: c.mutedForeground }]}>
          {counted ? t("APP", "PAGE_OF", { page, pages }) : t("APP", "PAGE_N", { page })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pager: { alignItems: "center", gap: 2 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", flexWrap: "wrap" },
  page: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  pageText: { fontSize: 13, fontWeight: "500", fontVariant: ["tabular-nums"] },
  gap: { width: 20, textAlign: "center" },
  status: { fontSize: 12, fontVariant: ["tabular-nums"] },
});
