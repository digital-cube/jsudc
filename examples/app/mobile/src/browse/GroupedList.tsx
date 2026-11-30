import type { CollectionListing } from "@jsudc/core";
import { MIN_TOUCH, UdcIcon, useI18n, useUdcTheme } from "@jsudc/react-native";
import { GROUP_LABEL, groupCollections } from "@jsudc/shared/menu";
import { ChevronRight } from "lucide-react-native";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { Hint } from "../ui";

const GROUP_ICON = {
  database: "lucide:database",
  files: "lucide:folder-open",
  internet: "lucide:globe",
} as const;

/**
 * The collections by group (database, files, internet), as the web's sidebar draws them when
 * the server serves no menu collection.
 */
export function GroupedList({
  collections,
  onOpen,
}: {
  collections: readonly CollectionListing[];
  onOpen: (name: string) => void;
}) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sections = groupCollections(collections).map(({ group, collections: data }) => ({
    group,
    data,
  }));
  return (
    <SectionList
      testID="grouped-list"
      sections={sections}
      keyExtractor={(l) => l.name}
      ListHeaderComponent={
        <View style={{ padding: 16, paddingBottom: 4 }}>
          <Hint>{t("MOBILE", "NO_MENU")}</Hint>
        </View>
      }
      ListEmptyComponent={
        <View style={{ padding: 16 }}>
          <Hint>{t("APP", "NO_COLLECTIONS")}</Hint>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text
          testID={`nav-group-${section.group}`}
          accessibilityRole="header"
          style={[styles.header, { color: c.mutedForeground, backgroundColor: c.background }]}
        >
          {t("APP", GROUP_LABEL[section.group]).toUpperCase()}
        </Text>
      )}
      renderItem={({ item, section }) => (
        <Pressable
          testID={`nav-${item.name}`}
          accessibilityRole="button"
          onPress={() => onOpen(item.name)}
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: pressed ? c.hover : c.surface, borderColor: c.border },
          ]}
        >
          <View style={[styles.tile, { backgroundColor: c.selected, borderRadius: theme.radius }]}>
            <UdcIcon name={GROUP_ICON[section.group]} size={18} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.foreground, fontSize: 16, fontWeight: "600" }}>
              {t("COLLECTIONS", item.name)}
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{item.name}</Text>
          </View>
          <ChevronRight size={16} color={c.mutedForeground} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  header: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
  },
  row: {
    minHeight: MIN_TOUCH + 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tile: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
});
