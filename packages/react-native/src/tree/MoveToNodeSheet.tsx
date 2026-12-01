// "Move to…" of the tree (React Native 13/19, spec 2026-11-30 §5.4): the no-drag reparent. A sheet
// lists every loaded node, indented as in the tree; a tap moves the node under the chosen one, as
// its last child (a drop "into" it). What `canDrop` refuses (the node itself, its own subtree) is
// greyed out and cannot be tapped; the current parent reads "Here now".
import type { Row, TreeOptions } from "@jsudc/core";
import { CheckIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { INDENT, type MoveChoice } from "./model.js";
import { useNodeLabel } from "./TreeRow.js";

/** @experimental may change until `@jsudc/react-native` ships. */
export interface MoveToNodeSheetProps {
  /** The node to move; `undefined` closes the sheet. */
  row: Row | undefined;
  choices: readonly MoveChoice[];
  opts: TreeOptions;
  onClose: () => void;
  /** Move `row` under `parent` (as its last child). */
  onMove: (row: Row, parent: Row) => void;
}

/**
 * The node picker of "Move to…".
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function MoveToNodeSheet({ row, choices, opts, onClose, onMove }: MoveToNodeSheetProps) {
  const { Sheet } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const kt = useKitT();
  const labelOf = useNodeLabel();
  const sans = fontFamilyOf(theme, "sans");
  const title = row ? kt("TREE_MOVE_UNDER", { title: labelOf(row, opts) }) : kt("MOVE_TO");
  return (
    <Sheet testID="tree-move-sheet" open={row !== undefined} onClose={onClose} title={title}>
      {choices.map((choice) => {
        const id = choice.row.__meta.id;
        const label = labelOf(choice.row, opts);
        const off = !choice.allowed || choice.current;
        const self = row !== undefined && id === row.__meta.id;
        return (
          <Pressable
            key={id}
            testID={`tree-move-to:${id}`}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: off, selected: choice.current }}
            disabled={off}
            onPress={() => {
              if (!row || off) return;
              onClose();
              onMove(row, choice.row);
            }}
            style={({ pressed }) => [
              styles.option,
              {
                paddingLeft: 16 + choice.depth * INDENT,
                borderBottomColor: c.border,
                backgroundColor: pressed && !off ? c.hover : "transparent",
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: off ? c.mutedForeground : c.foreground,
                  fontFamily: sans,
                  opacity: choice.allowed ? 1 : 0.55,
                },
              ]}
            >
              {label}
            </Text>
            {choice.current ? (
              <View style={styles.note}>
                <CheckIcon size={14} color={c.mutedForeground} />
                <Text style={[styles.noteText, { color: c.mutedForeground }]}>
                  {kt("MOVE_HERE")}
                </Text>
              </View>
            ) : !choice.allowed && !self ? (
              <Text
                testID="tree-move-refused"
                style={[styles.noteText, { color: c.mutedForeground }]}
              >
                {kt("TREE_MOVE_REFUSED")}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingRight: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1, fontSize: 15 },
  note: { flexDirection: "row", alignItems: "center", gap: 4 },
  noteText: { fontSize: 12 },
});
