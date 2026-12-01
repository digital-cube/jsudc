import type { Row } from "@jsudc/core";
import { ErrorState, MIN_TOUCH, useI18n, useNativeUiKit, useUdcTheme } from "@jsudc/react-native";
import {
  Archive,
  ChevronRight,
  FileText,
  Folder,
  Inbox,
  type LucideIcon,
  Newspaper,
  Send,
  Trash2,
} from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLiveCounts, useMailFolders } from "./model";

/** The icon of a folder's `role`; a custom folder has none of these. */
export const ROLE_ICONS: Record<string, LucideIcon> = {
  inbox: Inbox,
  sent: Send,
  drafts: FileText,
  archive: Archive,
  trash: Trash2,
  newsletters: Newspaper,
};

/**
 * The first screen of the Mail stack: the demo user's folders (`mail_folders` by `position`),
 * each with its role's icon and the unread badge from `unread_count`. A tap opens the folder's
 * messages. Without a user the mailbox answers "not signed in": the package's signed-out state.
 */
export function Folders({
  activeId,
  onOpen,
}: {
  /** The folder last opened, drawn selected. */
  activeId?: string | undefined;
  onOpen: (folder: Row) => void;
}) {
  const { t } = useI18n();
  const kit = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const folders = useMailFolders();
  useLiveCounts();

  if (folders.error) {
    return (
      <View testID="mail-folders" style={[styles.center, { backgroundColor: c.background }]}>
        <ErrorState error={folders.error} onRetry={() => void folders.refetch()} />
      </View>
    );
  }
  return (
    <ScrollView
      testID="mail-folders"
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={styles.list}
    >
      {folders.isLoading ? <kit.Spinner testID="mail-folders-loading" /> : null}
      <View
        style={{
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: theme.radius + 4,
          overflow: "hidden",
        }}
      >
        {folders.rows.map((f, i) => {
          const role = String(f.role);
          const Icon = ROLE_ICONS[role] ?? Folder;
          const unread = Number(f.unread_count ?? 0);
          const active = f.__meta.id === activeId;
          const name = String(f.name);
          return (
            <Pressable
              key={f.__meta.id}
              testID={`mail-folder-${role}`}
              accessibilityRole="button"
              accessibilityLabel={unread > 0 ? `${name}, ${unread} ${t("MAIL", "UNREAD")}` : name}
              accessibilityState={{ selected: active }}
              onPress={() => onOpen(f)}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: active ? c.selected : pressed ? c.hover : "transparent",
                  borderTopColor: c.border,
                  borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Icon size={20} color={active ? c.primary : c.mutedForeground} />
              <Text
                numberOfLines={1}
                style={{ flex: 1, color: c.foreground, fontSize: 16, fontWeight: "500" }}
              >
                {name}
              </Text>
              {unread > 0 ? (
                <Text
                  testID="mail-folder-unread"
                  style={{
                    color: c.primary,
                    backgroundColor: c.selected,
                    fontSize: 13,
                    fontWeight: "700",
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 999,
                    overflow: "hidden",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {unread}
                </Text>
              ) : null}
              <ChevronRight size={16} color={c.mutedForeground} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  list: { padding: 16, gap: 12 },
  row: {
    minHeight: MIN_TOUCH + 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
  },
});
