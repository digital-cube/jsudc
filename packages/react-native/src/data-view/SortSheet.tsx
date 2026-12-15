// The sort sheet (spec 2026-11-30 §5.1): the sortable fields of the view. A tap on a field sorts
// by it alone and cycles asc → desc → none (the web's header click); "+" adds it as the next key
// or cycles it in place (the web's shift-click). The keys are headless' `cycleSort`, so the
// view's `sort_cycle: toggle` (J6) holds here too: asc → desc → asc, never back to none.
import type { ColumnConfig, SortKey } from "@jsudc/core";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";

export interface SortSheetProps {
  open: boolean;
  onClose: () => void;
  columns: readonly ColumnConfig[];
  sort: readonly SortKey[];
  /** The web's `onSort(field, multi)`. */
  onSort: (field: string, multi: boolean) => void;
  onClear: () => void;
  label: (field: string) => string;
}

/**
 * The sort keys as a bottom sheet.
 */
export function SortSheet({
  open,
  onClose,
  columns,
  sort,
  onSort,
  onClear,
  label,
}: SortSheetProps) {
  const { Sheet, Button, IconButton } = useNativeUiKit();
  const kt = useKitT();
  const theme = useUdcTheme();
  const c = theme.colors;
  return (
    <Sheet
      testID="sort-sheet"
      open={open}
      onClose={onClose}
      title={kt("SORT_TITLE")}
      footer={
        <Button
          testID="sort-clear"
          label={kt("SORT_CLEAR")}
          disabled={sort.length === 0}
          onPress={() => {
            onClear();
            onClose();
          }}
        />
      }
    >
      <Text style={[styles.hint, { color: c.mutedForeground }]}>{kt("SORT_HINT")}</Text>
      {columns.map((col) => {
        const at = sort.findIndex((k) => k.field === col.field);
        const key = at === -1 ? undefined : sort[at];
        const dir = key ? (key.dir ?? "asc") : null;
        const Arrow = dir === "desc" ? ArrowDownIcon : ArrowUpIcon;
        return (
          <View key={col.field} style={[styles.row, { borderBottomColor: c.border }]}>
            <Pressable
              testID={`sort-field-${col.field}`}
              accessibilityRole="button"
              accessibilityLabel={label(col.field)}
              accessibilityState={{ selected: key !== undefined }}
              onPress={() => onSort(col.field, false)}
              style={styles.main}
            >
              <Text
                style={[
                  styles.label,
                  {
                    color: key ? c.primary : c.foreground,
                    fontFamily: fontFamilyOf(theme, "sans"),
                  },
                  key ? styles.on : null,
                ]}
              >
                {label(col.field)}
              </Text>
              {dir ? (
                <View testID={`sort-dir-${col.field}-${dir}`} style={styles.dir}>
                  {sort.length > 1 ? (
                    <Text style={[styles.rank, { color: c.primary }]}>{at + 1}</Text>
                  ) : null}
                  <Arrow size={16} color={c.primary} />
                </View>
              ) : null}
            </Pressable>
            <IconButton
              testID={`sort-then-${col.field}`}
              icon={PlusIcon}
              label={`${kt("SORT_THEN")} ${label(col.field)}`}
              variant="ghost"
              onPress={() => onSort(col.field, true)}
            />
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, marginBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  main: {
    flex: 1,
    minHeight: MIN_TOUCH,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: 8,
  },
  label: { fontSize: 15 },
  on: { fontWeight: "600" },
  dir: { flexDirection: "row", alignItems: "center", gap: 2 },
  rank: { fontSize: 11, fontWeight: "600" },
});
