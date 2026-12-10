// The kanban's sheets (spec 2026-11-30 §5.4): "Move to…", the no-drag path and the accessible one
// (a column, then a position: the top, before one of its cards, the bottom), and the card's
// read-only detail, the web's `CardDetailDialog` as a bottom sheet: the title, the body, then
// every live field as the table draws it, the board and bucket ids by their names.
import type { DescribeResponse, KanbanOptions, Row } from "@jsudc/core";
import { lookupOf } from "@jsudc/core";
import type { Bucket } from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { CheckIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { CellValue } from "../cells/CellValue.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import type { ColumnIds, MovePosition } from "./model.js";
import { bucketOfCard } from "./model.js";

export interface MoveToSheetProps {
  /** The card to move; `undefined` closes the sheet. */
  row: Row | undefined;
  buckets: readonly Bucket[];
  /** Columns the host's `canDrop` refused this card: not offered. */
  refused?: ReadonlySet<string> | undefined;
  ids: ColumnIds;
  rowById: ReadonlyMap<string, Row>;
  opts: KanbanOptions;
  onClose: () => void;
  onMove: (row: Row, toBucket: string, position: MovePosition) => void;
}

/**
 * "Move to…": the columns as a row of chips (the card's own first chosen), then the positions in
 * the chosen column. A tap on a position moves the card and closes the sheet.
 */
export function MoveToSheet({
  row,
  buckets: all,
  refused,
  ids,
  rowById,
  opts,
  onClose,
  onMove,
}: MoveToSheetProps) {
  const { Sheet, Chip } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const kt = useKitT();
  const buckets = refused && refused.size > 0 ? all.filter((b) => !refused.has(b.id)) : all;
  const id = row?.__meta.id ?? null;
  const own = id ? bucketOfCard(ids, id) : null;
  const [bucket, setBucket] = useState<string | null>(own);
  useEffect(() => setBucket(own), [own]);
  const target = bucket ?? own ?? buckets[0]?.id ?? null;
  const list = target ? (ids[target] ?? []) : [];
  const titleOf = (cid: string) => String(rowById.get(cid)?.[opts.card.title_field] ?? "—");
  const sans = fontFamilyOf(theme, "sans");

  const option = (
    key: string,
    testID: string,
    label: string,
    position: MovePosition,
    here = false,
  ) => (
    <Pressable
      key={key}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: here }}
      disabled={here}
      onPress={() => {
        if (!row || !target) return;
        onClose();
        onMove(row, target, position);
      }}
      style={({ pressed }) => [
        styles.option,
        { borderBottomColor: c.border, backgroundColor: pressed ? c.hover : "transparent" },
      ]}
    >
      <Text
        numberOfLines={2}
        style={[
          styles.optionText,
          { color: here ? c.mutedForeground : c.foreground, fontFamily: sans },
        ]}
      >
        {label}
      </Text>
      {here ? (
        <View style={styles.here}>
          <CheckIcon size={16} color={c.mutedForeground} />
          <Text style={[styles.hereText, { color: c.mutedForeground }]}>{kt("MOVE_HERE")}</Text>
        </View>
      ) : null}
    </Pressable>
  );

  // Positions of the chosen column. In the card's own column the slot it is in reads "Here now".
  const others = list.filter((x) => x !== id);
  const at = id && target === own ? list.indexOf(id) : -1;
  // Slot i of the column without the card: the top is slot 0 (so "before" starts at the second
  // card), the bottom is the last slot.
  const positions = [
    option("top", "move-to-top", kt("MOVE_TOP"), "top", at === 0),
    ...others
      .slice(1)
      .map((cid, i) =>
        option(
          `before-${cid}`,
          `move-to-before-${i + 1}`,
          kt("MOVE_BEFORE", { title: titleOf(cid) }),
          { before: cid },
          at === i + 1,
        ),
      ),
    ...(others.length > 0
      ? [option("bottom", "move-to-bottom", kt("MOVE_BOTTOM"), "bottom", at === others.length)]
      : []),
  ];

  return (
    <Sheet testID="move-to-sheet" open={row !== undefined} onClose={onClose} title={kt("MOVE_TO")}>
      <Text style={[styles.section, { color: c.mutedForeground }]}>{kt("MOVE_COLUMN")}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {buckets.map((b) => (
          <Chip
            key={b.id}
            testID={`move-to-column:${b.label}`}
            label={b.label}
            selected={b.id === target}
            onPress={() => setBucket(b.id)}
          />
        ))}
      </ScrollView>
      <Text style={[styles.section, { color: c.mutedForeground }]}>{kt("MOVE_POSITION")}</Text>
      <View testID="move-to-positions">{positions}</View>
    </Sheet>
  );
}

export interface CardDetailSheetProps {
  row: Row | undefined;
  describe: DescribeResponse;
  collection: string;
  /** Names for id fields the board knows that are not lookups (the board, the bucket), by field. */
  labels: Record<string, ReadonlyMap<string, string>>;
  onClose: () => void;
}

/**
 * A card, read-only: its title and body, then every live field as the table formats it.
 */
export function CardDetailSheet({
  row,
  describe,
  collection,
  labels,
  onClose,
}: CardDetailSheetProps) {
  const { Sheet } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const { schema, view } = describe;
  const opts = view.kanban_options;
  const titleField = opts?.card.title_field;
  const bodyField = opts?.card.body_field;
  const section = `TBL_${collection.toUpperCase()}`;
  const fields = schema.field_order.filter(
    (f) => !schema.fields[f]?.deleted && f !== titleField && f !== bodyField,
  );
  const body = row && bodyField ? row[bodyField] : null;
  return (
    <Sheet
      testID="kanban-detail"
      open={row !== undefined}
      onClose={onClose}
      title={String((row && titleField && row[titleField]) || "—")}
    >
      {row ? (
        <View>
          {typeof body === "string" && body ? (
            <Text
              testID="kanban-detail-body"
              style={[
                styles.body,
                { color: c.mutedForeground, fontFamily: fontFamilyOf(theme, "sans") },
              ]}
            >
              {body}
            </Text>
          ) : null}
          {fields.map((field) => {
            const def = schema.fields[field];
            const named = lookupOf(def) ? undefined : labels[field]?.get(String(row[field]));
            return (
              <View
                key={field}
                testID={`kanban-detail-${field}`}
                style={[styles.field, { borderBottomColor: c.border }]}
              >
                <Text style={[styles.label, { color: c.mutedForeground }]}>
                  {t(section, field)}
                </Text>
                <View style={styles.value}>
                  <CellValue
                    value={named ?? row[field]}
                    column={view.columns.find((col) => col.field === field) ?? { field }}
                    def={named === undefined ? def : undefined}
                    row={row}
                    collection={collection}
                    surface="card"
                    lookupExtras
                  />
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 11.5, fontWeight: "600", letterSpacing: 0.4, marginTop: 6, marginBottom: 6 },
  chips: { gap: 8, paddingBottom: 6 },
  option: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: { flex: 1, fontSize: 15 },
  here: { flexDirection: "row", alignItems: "center", gap: 4 },
  hereText: { fontSize: 12 },
  body: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  field: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { width: 110, fontSize: 12.5 },
  value: { flex: 1, minWidth: 0 },
});
