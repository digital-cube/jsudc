// The board switcher, the kanban's `toolbar` (spec 2026-11-30 §5.1, §5.4): "Board: <name> ▾" under
// the tabs; a tap opens a picker of the boards (searchable past eight). It writes `board` into the
// view's URL state (`useKanbanBoard`), the same parameter a deep link or a menu link carries.
import type { DescribeResponse } from "@jsudc/core";
import { useKanbanBoard } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { ChevronDownIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

/**
 * The board select of the kanban tab.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function KanbanBoardSwitcher({
  describe,
}: {
  collection: string;
  describe: DescribeResponse;
}) {
  const { Picker, Skeleton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const { boards, boardId, setBoard, isLoading } = useKanbanBoard(describe);
  const [open, setOpen] = useState(false);
  if (isLoading) return <Skeleton testID="board-switcher-pending" height={32} width={180} />;
  if (boards.length === 0) return null;
  const current = boards.find((b) => b.id === boardId);
  const word = t("APP", "KANBAN_BOARD");
  return (
    <>
      <Pressable
        testID="board-switcher"
        accessibilityRole="button"
        accessibilityLabel={`${word}: ${current?.label ?? ""}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.button,
          {
            borderColor: c.border,
            backgroundColor: pressed ? c.hover : c.surface,
            borderRadius: theme.radius * 1.5,
          },
        ]}
      >
        <Text style={[styles.word, { color: c.mutedForeground }]}>{word}:</Text>
        <Text
          testID="board-switcher-value"
          numberOfLines={1}
          style={[styles.value, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
        >
          {current?.label ?? "—"}
        </Text>
        <ChevronDownIcon size={16} color={c.mutedForeground} />
      </Pressable>
      <Picker
        testID="board-picker"
        open={open}
        onClose={() => setOpen(false)}
        title={word}
        value={boardId}
        options={boards.map((b) => ({ value: b.id, label: b.label }))}
        onSelect={(id: string) => {
          setOpen(false);
          setBoard(id);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: MIN_TOUCH - 8,
    maxWidth: "100%",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  word: { fontSize: 13 },
  value: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
});
