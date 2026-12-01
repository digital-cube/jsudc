// The folder listing's parts (React Native 16/19, spec 2026-11-30 §5.5): the breadcrumb row over the
// renderer, and the label of a folder, `..` or file row in the table's label column and on a card.
// A row's tap is the row's own (tap rule 2, `useRowGestures`): the label only draws the icon and
// names the row for a flow (`folder-link-<path>`, `file-link-<path>`).

import type { Row } from "@jsudc/core";
import { type FolderNav, folderCrumbs, isFolderRow } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import {
  ChevronRightIcon,
  CornerLeftUpIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
} from "lucide-react-native";
import { type ReactNode, useRef } from "react";
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MIN_TOUCH } from "../kit/types.js";
import { useUdcTheme } from "../theme/theme.js";

/** The `..` row's label, as the filesystem source writes it. */
export const UP_LABEL = "..";

/**
 * Where the listing is: the root, then each folder down to the open one; each opens on a tap. It
 * scrolls sideways, kept at its end, and says the open folder to a screen reader and a flow
 * (`folder-summary`: "Folder: docs/archive", the root as its word).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FolderBar({
  folder,
  onOpen,
}: {
  folder: string | null;
  onOpen: (path: string) => void;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const scroll = useRef<ScrollViewInstance>(null);
  const crumbs = folderCrumbs(folder);
  const rootWord = t("APP", "FOLDER_ROOT");
  const crumb = (key: string, label: string, path: string, last: boolean) => (
    <Pressable
      key={key}
      testID={key}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: last }}
      hitSlop={{ top: (MIN_TOUCH - 28) / 2, bottom: (MIN_TOUCH - 28) / 2 }}
      onPress={() => onOpen(path)}
      style={({ pressed }) => [
        styles.crumb,
        { borderRadius: theme.radius },
        pressed ? { backgroundColor: c.hover } : null,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.crumbText,
          { color: last ? c.foreground : c.mutedForeground },
          last ? styles.current : null,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View
      testID="folder-bar"
      style={[styles.bar, { borderBottomColor: c.border, backgroundColor: c.muted }]}
    >
      <FolderOpenIcon size={16} color={c.semInfo} />
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.crumbs}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {crumb("crumb-root", rootWord, "", crumbs.length === 0)}
        {crumbs.map((x, i) => (
          <View key={x.path} style={styles.step}>
            <ChevronRightIcon size={14} color={c.mutedForeground} />
            {crumb(`crumb-${x.path}`, x.name, x.path, i === crumbs.length - 1)}
          </View>
        ))}
      </ScrollView>
      {/* What a flow asserts: the open folder, as one line. */}
      <View
        testID="folder-summary"
        accessible
        accessibilityLabel={`${t("APP", "FOLDER_PATH")}: ${folder || rootWord}`}
        style={styles.summary}
      />
    </View>
  );
}

/**
 * A row's label in a folder listing: a folder (or `..`) with its icon in the info tone, a file
 * with a file icon. `testID` names it by path for a flow.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FolderLabel({
  row,
  nav,
  children,
}: {
  row: Row;
  nav: FolderNav;
  children: ReactNode;
}) {
  const theme = useUdcTheme();
  const c = theme.colors;
  const dir = isFolderRow(row, nav);
  const up = dir && row[nav.options.label_field] === UP_LABEL;
  const Icon = up ? CornerLeftUpIcon : dir ? FolderIcon : FileIcon;
  const path = String(row[nav.options.path_field] ?? "");
  return (
    <View testID={`${dir ? "folder" : "file"}-link-${up ? UP_LABEL : path}`} style={styles.label}>
      <Icon size={16} color={dir ? c.semInfo : c.mutedForeground} />
      <View style={styles.labelText}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 40,
  },
  crumbs: { flexDirection: "row", alignItems: "center", paddingRight: 12 },
  step: { flexDirection: "row", alignItems: "center" },
  crumb: { paddingHorizontal: 6, paddingVertical: 4, minHeight: 28, justifyContent: "center" },
  crumbText: { fontSize: 13 },
  current: { fontWeight: "600" },
  summary: { position: "absolute", right: 0, bottom: 0, width: 1, height: 1 },
  label: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0, flexShrink: 1 },
  labelText: { flexShrink: 1, minWidth: 0 },
});
