import type { CollectionListing } from "@jsudc/core";
import { useUdcAllRows } from "@jsudc/react/headless";
import { MIN_TOUCH, UdcIcon, useI18n, useNativeUiKit, useUdcTheme } from "@jsudc/react-native";
import {
  buildMenu,
  loadMenuExpanded,
  type MenuItem,
  menuLabel,
  saveMenuExpanded,
  visibleItems,
  withOpen,
} from "@jsudc/shared/menu";
import { ChevronRight } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { LoadError } from "./LoadError";

const INDENT = 18;

/** A collection's own leaf keeps the web's test id `nav-<collection>`; every other node `menu-<code>`. */
export function testIdOf(item: MenuItem): string {
  const m = item.isDynamic && item.url ? /^\/udc\/([a-z0-9_]+)$/.exec(item.url) : null;
  return m ? `nav-${m[1]}` : `menu-${item.code}`;
}

/**
 * The menu collection as a native tree (the web's `MenuTree`, on the shared model of
 * `@jsudc/shared/menu`): every row in one list, nested by `parent_id`, ordered, labelled through
 * `translation_key`, each with its icon. A node with children opens and closes; a leaf goes to
 * the route its `url` maps to. What is open is kept under `udc:menu:expanded`, as on the web.
 */
export function MenuTree({
  listing,
  onOpenLeaf,
}: {
  listing: CollectionListing;
  onOpenLeaf: (item: MenuItem) => void;
}) {
  const { t, tMaybe } = useI18n();
  const theme = useUdcTheme();
  const kit = useNativeUiKit();
  const data = useUdcAllRows({ collection: listing.name, capabilities: listing.capabilities });
  const items = useMemo(
    () => buildMenu(data.rows, (key, code) => menuLabel(key, code, tMaybe)),
    [data.rows, tMaybe],
  );
  const [open, setOpen] = useState<readonly string[]>(() => loadMenuExpanded() ?? []);
  const toggle = useCallback((id: string) => {
    setOpen((o) => {
      const n = o.includes(id) ? o.filter((i) => i !== id) : withOpen(o, [id]);
      saveMenuExpanded(n);
      return n;
    });
  }, []);
  const openSet = useMemo(() => new Set(open), [open]);
  const rows = useMemo(() => visibleItems(items, openSet), [items, openSet]);

  if (data.isLoading) {
    return (
      <View style={{ padding: 16, gap: 12 }} testID="menu-loading">
        {[80, 60, 70, 50, 65].map((w) => (
          <kit.Skeleton key={w} width={`${w}%`} height={22} />
        ))}
      </View>
    );
  }
  if (data.error && data.rows.length === 0) {
    return <LoadError error={data.error} onRetry={() => void data.refetch()} />;
  }
  const c = theme.colors;
  return (
    <FlatList
      testID="menu-tree"
      accessibilityLabel={t("APP", "NAV_MENU")}
      data={rows}
      keyExtractor={(i) => i.id}
      contentContainerStyle={{ paddingVertical: 8 }}
      refreshControl={
        <RefreshControl
          refreshing={data.isFetching && !data.isLoading}
          onRefresh={() => void data.refetch()}
          tintColor={c.primary}
          colors={[c.primary]}
        />
      }
      renderItem={({ item }) => {
        const hasChildren = item.children.length > 0;
        const expanded = hasChildren && openSet.has(item.id);
        const root = item.depth === 0;
        return (
          <Pressable
            testID={testIdOf(item)}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={hasChildren ? { expanded } : {}}
            onPress={() => (hasChildren ? toggle(item.id) : onOpenLeaf(item))}
            style={({ pressed }) => [
              styles.row,
              {
                paddingLeft: 12 + item.depth * INDENT,
                backgroundColor: pressed ? c.hover : "transparent",
              },
            ]}
          >
            <View style={styles.chevron}>
              {hasChildren ? (
                <View style={expanded ? styles.rotated : undefined}>
                  <ChevronRight size={16} color={c.mutedForeground} />
                </View>
              ) : null}
            </View>
            <View
              style={[
                styles.iconTile,
                { backgroundColor: root ? c.selected : "transparent", borderRadius: theme.radius },
              ]}
              testID="menu-icon"
            >
              <UdcIcon name={item.icon} size={18} color={root ? c.primary : c.mutedForeground} />
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: c.foreground, fontWeight: root ? "700" : "500" },
                root ? styles.rootLabel : null,
              ]}
            >
              {item.label}
            </Text>
            {hasChildren ? (
              <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{item.children.length}</Text>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: MIN_TOUCH + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingRight: 16,
  },
  chevron: { width: 16, alignItems: "center" },
  rotated: { transform: [{ rotate: "90deg" }] },
  iconTile: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  label: { flex: 1, fontSize: 16 },
  rootLabel: { letterSpacing: 0.3 },
});
