// One kanban column on a phone (spec 2026-11-30 §5.4): the header (the bucket's colour, its name,
// the count with `show_count`, the column menu: Rename, Move left / right with `buckets_sortable`,
// Delete when empty; each drawn disabled where the host's `bucketActions` says `false`), the cards in a vertical scroll up to `max_visible_tickets` then "Show N
// more", the drop slot while a card is dragged over it, and quick-add at its foot
// (`show_add_ticket_button`). A long-press on the header lifts the column when the board's
// columns may be reordered. The column reports where its cards are drawn, so the board can tell
// which slot a finger is over.
import type { KanbanOptions, Row, SchemaDoc } from "@jsudc/core";
import {
  type AddWhere,
  ALL_BUCKET_ACTIONS,
  type Bucket,
  type BucketActionsAllowed,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react-native";
import { useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { toneFill } from "../cells/tone.js";
import { useNativeUiKit } from "../kit/context.js";
import type { MenuItem } from "../kit/types.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { KanbanCard, PendingCard } from "./KanbanCard.js";
import type { CardFrame } from "./model.js";

export interface PendingAdd {
  key: number;
  bucketId: string;
  where: AddWhere;
  title: string;
}

export interface KanbanColumnProps {
  bucket: Bucket;
  /** Its place on the board and how many columns there are (Move left / right). */
  index: number;
  count: number;
  width: number;
  /** Card ids in column order. */
  ids: readonly string[];
  rowById: ReadonlyMap<string, Row>;
  opts: KanbanOptions;
  schema: SchemaDoc;
  readOnly: boolean;
  pending: readonly PendingAdd[];
  /** The card being dragged (drawn faded where it was). */
  liftedId: string | null;
  /** The column is lifted (drawn faded). */
  lifted: boolean;
  /** The host's `canDrop` refused the dragged card here: no drop target, drawn dimmed. */
  dropRefused?: boolean;
  /** Where the drop slot is drawn in this column's content, while a card is over it. */
  slotY: number | null;
  /** A drag is on: the column does not scroll under the finger. */
  dragging: boolean;
  onScrollY: (y: number) => void;
  /** Where the card list starts in the column, dp. */
  onCardsLayout: (y: number) => void;
  onCardLayout: (id: string, frame: CardFrame) => void;
  onOpen: (row: Row) => void;
  onCardMenu: (row: Row) => void;
  onMoveTo: (row: Row) => void;
  onLiftCard: (row: Row, e: GestureResponderEvent) => void;
  onLiftColumn: (e: GestureResponderEvent) => void;
  onPressOut: () => void;
  onQuickAdd: (title: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  onMoveColumn: (toIndex: number) => void;
  /**
   * What the host's `bucketActions` allows for this bucket (K2): an action switched off is drawn
   * disabled in the menu, and `move: false` keeps the header from lifting the column.
   */
  actions?: BucketActionsAllowed | undefined;
  /**
   * A text field of the column opened or closed (quick-add, rename): the board turns back to the
   * column, as a focused field scrolls the board off its snap on Android.
   */
  onEditing?: (() => void) | undefined;
}

export function KanbanColumn(props: KanbanColumnProps) {
  const { bucket, ids, rowById, opts, schema, readOnly, width } = props;
  const { IconButton, Menu, TextField, Button } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const { t, intlLocale } = useI18n();
  const [visible, setVisible] = useState(opts.buckets.max_visible_tickets);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const actions = props.actions ?? ALL_BUCKET_ACTIONS;
  // Move left / right (`buckets_sortable`); the long-press lifts only a column the host lets move.
  const sortable = Boolean(opts.board.buckets_sortable) && !readOnly;
  const liftable = sortable && actions.move;
  // Rename and delete (`board.buckets_editable`).
  const editable = opts.board.buckets_editable !== false && !readOnly;
  const showAdd = opts.buckets.show_add_ticket_button && !readOnly;
  const shown = ids.slice(0, visible);
  const hidden = ids.length - shown.length;
  const dot = bucket.color ? toneFill(theme, bucket.color).fg : c.borderStrong;
  const fmt = (n: number) => new Intl.NumberFormat(intlLocale).format(n);

  const editing = () => props.onEditing?.();
  const commitRename = () => {
    const name = renaming?.trim();
    setRenaming(null);
    editing();
    if (name && name !== bucket.label) props.onRename(name);
  };
  const commitAdd = () => {
    const title = adding?.trim();
    setAdding(null);
    editing();
    if (title) props.onQuickAdd(title);
  };

  const rename: MenuItem[] = [
    {
      key: "rename",
      label: t("APP", "KANBAN_RENAME"),
      icon: PencilIcon,
      disabled: !actions.rename,
      onPress: () => {
        setRenaming(bucket.label);
        editing();
      },
    },
  ];
  const items: MenuItem[] = [
    ...(editable ? rename : []),
    ...(sortable
      ? [
          {
            key: "left",
            label: t("APP", "KANBAN_MOVE_LEFT"),
            icon: ArrowLeftIcon,
            disabled: !actions.move || props.index === 0,
            onPress: () => props.onMoveColumn(props.index - 1),
          },
          {
            key: "right",
            label: t("APP", "KANBAN_MOVE_RIGHT"),
            icon: ArrowRightIcon,
            disabled: !actions.move || props.index >= props.count - 1,
            onPress: () => props.onMoveColumn(props.index + 1),
          },
        ]
      : []),
    ...(editable
      ? [
          {
            key: "delete",
            // A phone has no hover: a disabled Delete says why in its label.
            label:
              ids.length > 0
                ? t("APP", "KANBAN_DELETE_NOT_EMPTY")
                : actions.delete
                  ? t("APP", "KANBAN_DELETE")
                  : t("APP", "KANBAN_DELETE_NOT_ALLOWED"),
            icon: Trash2Icon,
            destructive: true,
            disabled: ids.length > 0 || !actions.delete,
            onPress: props.onDelete,
          },
        ]
      : []),
  ];

  const header = (
    <View style={styles.header}>
      {opts.buckets.show_color_dot !== false ? (
        <View testID="kanban-column-dot" style={[styles.dot, { backgroundColor: dot }]} />
      ) : null}
      {renaming !== null ? (
        <View style={styles.flex}>
          <TextField
            testID="kanban-rename-input"
            value={renaming}
            onChangeText={setRenaming}
            accessibilityLabel={t("APP", "KANBAN_RENAME")}
            autoFocus
            onSubmitEditing={commitRename}
            onBlur={() => setRenaming(null)}
          />
        </View>
      ) : (
        <Text
          testID="kanban-column-name"
          numberOfLines={opts.buckets.name_overflow === "wrap" ? 2 : 1}
          style={[styles.name, { color: c.foreground, fontFamily: sans }]}
        >
          {bucket.label}
        </Text>
      )}
      {opts.buckets.show_count && renaming === null ? (
        <Text testID="kanban-column-count" style={[styles.count, { color: c.mutedForeground }]}>
          {fmt(ids.length)}
        </Text>
      ) : null}
      <View style={styles.flex} />
      {readOnly || items.length === 0 ? null : (
        <IconButton
          testID="kanban-column-menu"
          icon={EllipsisIcon}
          variant="ghost"
          label={t("APP", "KANBAN_BUCKET_MENU", { name: bucket.label })}
          onPress={() => setMenu(true)}
        />
      )}
    </View>
  );

  return (
    <View
      testID={`kanban-column:${bucket.label}`}
      style={[
        styles.column,
        {
          width,
          backgroundColor: c.muted,
          borderColor: c.border,
          borderRadius: theme.radius * 1.75,
        },
        props.lifted ? styles.faded : null,
        props.dropRefused ? styles.refused : null,
      ]}
    >
      {liftable ? (
        <Pressable
          testID="kanban-column-header"
          onLongPress={props.onLiftColumn}
          onPressOut={props.onPressOut}
          delayLongPress={350}
        >
          {header}
        </Pressable>
      ) : (
        <View testID="kanban-column-header">{header}</View>
      )}

      <ScrollView
        testID="kanban-column-cards"
        style={styles.flex}
        contentContainerStyle={styles.cards}
        nestedScrollEnabled
        scrollEnabled={!props.dragging}
        scrollEventThrottle={32}
        onScroll={(e) => props.onScrollY(e.nativeEvent.contentOffset.y)}
        onLayout={(e: LayoutChangeEvent) => props.onCardsLayout(e.nativeEvent.layout.y)}
      >
        {shown.map((id) => {
          const row = rowById.get(id);
          return row ? (
            <KanbanCard
              key={id}
              row={row}
              opts={opts}
              schema={schema}
              lifted={props.liftedId === id}
              onOpen={props.onOpen}
              onMenu={props.onCardMenu}
              onLayout={(e) =>
                props.onCardLayout(id, {
                  y: e.nativeEvent.layout.y,
                  height: e.nativeEvent.layout.height,
                })
              }
              {...(readOnly
                ? {}
                : {
                    onLift: props.onLiftCard,
                    onPressOut: props.onPressOut,
                    onMoveTo: props.onMoveTo,
                  })}
            />
          ) : null;
        })}
        {hidden > 0 ? (
          <Button
            testID="kanban-show-more"
            size="sm"
            variant="ghost"
            label={t("APP", "KANBAN_SHOW_MORE", { n: fmt(hidden) })}
            // M2: `show_more: "all"` shows the rest in one press; no "Show fewer" here.
            onPress={() =>
              setVisible((v) =>
                opts.buckets.show_more === "all"
                  ? Number.POSITIVE_INFINITY
                  : v + opts.buckets.max_visible_tickets,
              )
            }
          />
        ) : null}
        {ids.length === 0 && props.pending.length === 0 ? (
          <View
            testID="kanban-empty-column"
            style={[styles.empty, { borderColor: c.borderStrong, borderRadius: theme.radius }]}
          >
            <Text style={[styles.emptyText, { color: c.mutedForeground }]}>
              {t("APP", "KANBAN_EMPTY_COLUMN")}
            </Text>
          </View>
        ) : null}
        {props.pending.map((p) => (
          <PendingCard key={p.key} title={p.title} />
        ))}
        {props.slotY !== null ? (
          <View
            testID="kanban-drop-slot"
            pointerEvents="none"
            style={[styles.slot, { top: props.slotY - 3, backgroundColor: c.primary }]}
          />
        ) : null}
      </ScrollView>

      {showAdd ? (
        <View style={[styles.foot, { borderTopColor: c.border }]}>
          {adding !== null ? (
            <TextField
              testID="kanban-add-input-bottom"
              value={adding}
              onChangeText={setAdding}
              placeholder={t("APP", "KANBAN_ADD_TICKET")}
              accessibilityLabel={t("APP", "KANBAN_ADD_TICKET")}
              autoFocus
              onSubmitEditing={commitAdd}
              onBlur={() => setAdding(null)}
            />
          ) : (
            <Pressable
              testID="kanban-add-bottom"
              accessibilityRole="button"
              accessibilityLabel={`${t("APP", "KANBAN_ADD_TICKET")}: ${bucket.label}`}
              onPress={() => {
                setAdding("");
                editing();
              }}
              style={({ pressed }) => [
                styles.add,
                { borderRadius: theme.radius },
                pressed ? { backgroundColor: c.hover } : null,
              ]}
            >
              <PlusIcon size={16} color={c.mutedForeground} />
              <Text style={[styles.addText, { color: c.mutedForeground, fontFamily: sans }]}>
                {t("APP", "KANBAN_ADD_TICKET")}
              </Text>
            </Pressable>
          )}
        </View>
      ) : null}

      <Menu
        testID="kanban-bucket"
        open={menu}
        onClose={() => setMenu(false)}
        title={bucket.label}
        items={items}
      />
    </View>
  );
}

/** "+ Add bucket" after the last column (`extendable_with_buckets`). */
export function AddBucketSlot({
  width,
  onAdd,
  onEditing,
}: {
  width: number;
  onAdd: (name: string) => void;
  /** The field opened or closed: the board turns to the slot. */
  onEditing?: (() => void) | undefined;
}) {
  const { TextField } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const [name, setName] = useState<string | null>(null);
  const commit = () => {
    const n = name?.trim();
    setName(null);
    onEditing?.();
    if (n) onAdd(n);
  };
  return (
    <View testID="kanban-add-bucket-slot" style={{ width }}>
      {name !== null ? (
        <TextField
          testID="kanban-add-bucket-input"
          value={name}
          onChangeText={setName}
          placeholder={t("APP", "KANBAN_ADD_BUCKET")}
          accessibilityLabel={t("APP", "KANBAN_ADD_BUCKET")}
          autoFocus
          onSubmitEditing={commit}
          onBlur={() => setName(null)}
        />
      ) : (
        <Pressable
          testID="kanban-add-bucket"
          accessibilityRole="button"
          accessibilityLabel={t("APP", "KANBAN_ADD_BUCKET")}
          onPress={() => {
            setName("");
            onEditing?.();
          }}
          style={({ pressed }) => [
            styles.addBucket,
            {
              borderColor: c.borderStrong,
              borderRadius: theme.radius * 1.75,
              backgroundColor: pressed ? c.hover : "transparent",
            },
          ]}
        >
          <PlusIcon size={18} color={c.mutedForeground} />
          <Text style={[styles.addText, { color: c.mutedForeground }]}>
            {t("APP", "KANBAN_ADD_BUCKET")}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  faded: { opacity: 0.4 },
  refused: { opacity: 0.45 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingLeft: 12,
    paddingRight: 2,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  name: { fontSize: 14.5, fontWeight: "700", flexShrink: 1 },
  count: { fontSize: 13, fontVariant: ["tabular-nums"] },
  flex: { flex: 1 },
  cards: { paddingHorizontal: 8, paddingBottom: 10, gap: 8 },
  empty: {
    height: 64,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { fontSize: 12.5 },
  slot: { position: "absolute", left: 8, right: 8, height: 6, borderRadius: 3 },
  foot: { borderTopWidth: StyleSheet.hairlineWidth, padding: 6 },
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 8 },
  addText: { fontSize: 13.5, fontWeight: "500" },
  addBucket: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderStyle: "dashed",
  },
});
