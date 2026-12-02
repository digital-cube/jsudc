// One line of the native tree (React Native 13/19, spec 2026-11-30 §5.4): a node (indent, chevron,
// avatar or icon, the orphan marker, the label with the search term marked, the path, the child
// count, "⋮"), the reply composer under a node, or a lazy branch being read.
import type { Row, TreeOptions } from "@jsudc/core";
import {
  type DropTarget,
  highlightParts,
  i18nKey,
  type RowTone,
  resolveRowColor,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { ChevronRightIcon, CornerLeftUpIcon, EllipsisVerticalIcon } from "lucide-react-native";
import { createContext, type ReactNode, useContext, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { toneFill } from "../cells/tone.js";
import { useKitT } from "../i18n/useKitT.js";
import { useResolveIcon } from "../icons/registry.js";
import { useNativeUiKit } from "../kit/context.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { INDENT, type TreeItem } from "./model.js";

/** What every line reads from the tree around it. */
export interface TreeRowCtx {
  opts: TreeOptions;
  rowColor: Parameters<typeof resolveRowColor>[1];
  /** The highlighted search term ("" when none). */
  term: string;
  orphans: ReadonlySet<string>;
  can: { rename: boolean; reply: boolean; reparent: boolean };
  /** The node being renamed inline. */
  renaming: string | null;
  /** The lifted node, and the drop under the finger with its verdict. */
  lifted: string | null;
  over: { target: DropTarget; ok: boolean } | null;
  toggle: (id: string, open: boolean) => void;
  /** A tap on the line (not its chevron or "⋮"). */
  press: (row: Row, hasChildren: boolean, open: boolean) => void;
  openMenu: (row: Row) => void;
  longPress: (row: Row, e: GestureResponderEvent) => void;
  pressOut: (row: Row) => void;
  rename: (row: Row, label: string | null) => void;
  reply: (parent: Row, text: string) => Promise<void>;
  cancelReply: () => void;
}

export const TreeRowContext = createContext<TreeRowCtx | null>(null);

function useTreeRow(): TreeRowCtx {
  const ctx = useContext(TreeRowContext);
  if (!ctx) throw new Error("a tree line needs the tree around it");
  return ctx;
}

/**
 * The label of a node as text: with `label_i18n` the `<SECTION>_<TERM>` key read through `t`,
 * else the value.
 */
export function useNodeLabel(): (row: Row, opts: TreeOptions) => string {
  const { tMaybe } = useI18n();
  return (row, opts) => {
    const raw = row[opts.label_field];
    const text = raw === null || raw === undefined ? "" : String(raw);
    const key = opts.label_i18n ? i18nKey(text) : null;
    return (key && tMaybe(key[0], key[1])) || text || "—";
  };
}

/** The label with every occurrence of the term marked (`tree-highlight`). */
function Label({ text, term, color }: { text: string; term: string; color: string }) {
  const theme = useUdcTheme();
  const parts = highlightParts(text, term);
  return (
    <Text style={[styles.label, { color, fontFamily: fontFamilyOf(theme, "sans") }]}>
      {parts.map((p) =>
        p.match ? (
          <Text
            key={p.at}
            testID="tree-highlight"
            style={{
              backgroundColor: theme.colors.semWarningBg,
              color: theme.colors.foreground,
              fontWeight: "600",
            }}
          >
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </Text>
  );
}

/** A line of the tree, by its kind. */
export function TreeLine({ item }: { item: TreeItem }) {
  if (item.kind === "loading") return <LoadingLine depth={item.depth} />;
  if (item.kind === "reply") return <ReplyComposer parent={item.parent} depth={item.depth} />;
  return <NodeLine item={item} />;
}

function NodeLine({ item }: { item: Extract<TreeItem, { kind: "node" }> }) {
  const ctx = useTreeRow();
  const { IconButton } = useNativeUiKit();
  const { t } = useI18n();
  const kt = useKitT();
  const theme = useUdcTheme();
  const c = theme.colors;
  const resolve = useResolveIcon();
  const labelOf = useNodeLabel();
  const { row, depth, open, hasChildren, count } = item;
  const { opts } = ctx;
  const id = row.__meta.id;
  const label = labelOf(row, opts);
  const tone: RowTone | null = resolveRowColor(row, ctx.rowColor);
  const edge = tone?.color ?? tone?.bg;
  const avatar = opts.avatar_field ? row[opts.avatar_field] : undefined;
  const Icon = opts.icon_field ? resolve(row[opts.icon_field]) : null;
  const path = opts.path_field ? row[opts.path_field] : undefined;
  const orphan = ctx.orphans.has(id);
  const lifted = ctx.lifted === id;
  const over = ctx.over && ctx.over.target.id === id ? ctx.over : null;
  const into = over?.target.kind === "into";
  const before = over?.target.kind === "before";
  // While a node is lifted, a line it may not go into says so.
  const refused = over !== null && !over.ok;
  const renaming = ctx.renaming === id;
  // What the line shows between its chevron and its "⋮", around the label (or the rename field).
  const parts = (text: ReactNode) => (
    <>
      {typeof avatar === "string" && avatar ? (
        <View testID="tree-avatar" style={[styles.avatar, { backgroundColor: c.semInfoBg }]}>
          <Text style={[styles.avatarText, { color: c.semInfo }]}>{avatar}</Text>
        </View>
      ) : Icon ? (
        <View testID="tree-icon" style={styles.icon}>
          <Icon size={16} color={c.mutedForeground} />
        </View>
      ) : null}
      {orphan ? (
        <View
          testID="tree-orphan"
          accessible
          accessibilityLabel={t("APP", "TREE_ORPHAN")}
          style={styles.icon}
        >
          <CornerLeftUpIcon size={14} color={c.mutedForeground} />
        </View>
      ) : null}
      <View style={styles.text}>{text}</View>
      {count > 0 ? (
        <View style={[styles.count, { backgroundColor: c.muted }]}>
          <Text testID="tree-count" style={[styles.countText, { color: c.mutedForeground }]}>
            {count}
          </Text>
        </View>
      ) : null}
    </>
  );

  return (
    <View
      testID={`tree-node:${id}`}
      // Kept in Android's accessibility tree with its parts under it (a plain View is flattened
      // away and its chevron, count and "⋮" hang off the list): a node is addressable (§7.8).
      importantForAccessibility="yes"
      accessibilityState={{ expanded: hasChildren ? open : undefined, busy: lifted }}
      style={[
        styles.node,
        { paddingLeft: 8 + depth * INDENT, borderBottomColor: c.border },
        into && over?.ok ? { backgroundColor: c.selected } : null,
        refused ? { backgroundColor: c.semDangerBg } : null,
        lifted ? styles.liftedSource : null,
      ]}
    >
      {edge ? (
        <View
          testID="tree-row-color"
          style={[styles.edge, { backgroundColor: toneFill(theme, edge).fg }]}
        />
      ) : null}
      {over ? (
        <View
          testID={!over.ok ? "tree-drop-refused" : into ? "tree-drop-into" : "tree-drop-gap"}
          pointerEvents="none"
          style={styles.marker}
        />
      ) : null}
      {before ? (
        <View
          testID={over?.ok ? "tree-drop-before" : "tree-drop-before-refused"}
          pointerEvents="none"
          style={[
            styles.gapLine,
            { left: 8 + depth * INDENT, backgroundColor: over?.ok ? c.primary : c.semDanger },
          ]}
        />
      ) : null}
      {hasChildren ? (
        <Pressable
          testID="tree-toggle"
          accessibilityRole="button"
          accessibilityLabel={t("APP", open ? "TREE_COLLAPSE" : "TREE_EXPAND")}
          accessibilityState={{ expanded: open }}
          hitSlop={8}
          onPress={() => ctx.toggle(id, !open)}
          style={styles.toggle}
        >
          <View style={open ? styles.chevronOpen : null}>
            <ChevronRightIcon size={16} color={c.mutedForeground} />
          </View>
        </Pressable>
      ) : (
        <View style={styles.toggle} />
      )}
      {renaming ? (
        // While it renames the line is no button: iOS leaves a field inside the row's button out of
        // the accessibility tree (VoiceOver cannot reach it), even with the button not
        // `accessible`.
        <View testID="tree-row" style={styles.body}>
          {parts(<RenameField initial={label} onDone={(v) => ctx.rename(row, v)} />)}
        </View>
      ) : (
        <Pressable
          testID="tree-row"
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={ctx.can.reparent ? kt("TREE_DRAG_HINT") : undefined}
          onPress={() => ctx.press(row, hasChildren, open)}
          onLongPress={(e) => ctx.longPress(row, e)}
          onPressOut={() => ctx.pressOut(row)}
          delayLongPress={300}
          style={({ pressed }) => [
            styles.body,
            pressed && !lifted ? { backgroundColor: c.hover } : null,
          ]}
        >
          {parts(
            // The testID on the outer text: a nested one is a span on Android, without an id.
            <Text testID="tree-label" numberOfLines={3}>
              <Label text={label} term={ctx.term} color={c.foreground} />
              {typeof path === "string" && path ? (
                <Text testID="tree-path" style={[styles.path, { color: c.mutedForeground }]}>
                  {`  ${path}`}
                </Text>
              ) : null}
            </Text>,
          )}
        </Pressable>
      )}
      <IconButton
        testID="tree-menu"
        icon={EllipsisVerticalIcon}
        label={`${kt("TREE_NODE_MENU")}: ${label}`}
        variant="ghost"
        onPress={() => ctx.openMenu(row)}
      />
    </View>
  );
}

/** The label as an inline field: the return key saves, leaving the field saves, an empty one cancels. */
function RenameField({ initial, onDone }: { initial: string; onDone: (v: string | null) => void }) {
  const { t } = useI18n();
  const label = t("APP", "TREE_RENAME");
  const theme = useUdcTheme();
  const c = theme.colors;
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    const next = v?.trim() ?? "";
    onDone(next && next !== initial ? next : null);
  };
  return (
    <TextInput
      testID="tree-rename-input"
      accessibilityLabel={label}
      value={value}
      onChangeText={setValue}
      autoFocus
      selectTextOnFocus
      returnKeyType="done"
      onSubmitEditing={() => finish(value)}
      onBlur={() => finish(value)}
      style={[
        styles.rename,
        {
          color: c.foreground,
          borderColor: c.ring,
          backgroundColor: c.surface,
          borderRadius: theme.radius,
          fontFamily: fontFamilyOf(theme, "sans"),
        },
      ]}
    />
  );
}

function ReplyComposer({ parent, depth }: { parent: Row; depth: number }) {
  const ctx = useTreeRow();
  const { TextField, Button } = useNativeUiKit();
  const { t } = useI18n();
  const kt = useKitT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    ctx.reply(parent, body).catch(() => setBusy(false));
  };
  return (
    <View testID="tree-reply" style={[styles.reply, { paddingLeft: 8 + depth * INDENT + 24 }]}>
      <TextField
        testID="tree-reply-input"
        value={text}
        onChangeText={setText}
        placeholder={t("APP", "TREE_REPLY_PLACEHOLDER")}
        accessibilityLabel={t("APP", "TREE_REPLY")}
        multiline
        autoFocus
        editable={!busy}
      />
      <View style={styles.replyButtons}>
        <Button
          testID="tree-reply-cancel"
          size="sm"
          variant="ghost"
          label={kt("CANCEL")}
          onPress={ctx.cancelReply}
          disabled={busy}
        />
        <Button
          testID="tree-reply-send"
          size="sm"
          label={kt("TREE_SEND")}
          onPress={send}
          loading={busy}
          disabled={!text.trim()}
        />
      </View>
    </View>
  );
}

function LoadingLine({ depth }: { depth: number }) {
  const { Spinner } = useNativeUiKit();
  const { t } = useI18n();
  const c = useUdcTheme().colors;
  return (
    <View
      testID="tree-branch-loading"
      style={[styles.loading, { paddingLeft: 8 + depth * INDENT + 24 }]}
    >
      <Spinner size="small" />
      <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{t("APP", "TREE_LOADING")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  node: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingRight: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  liftedSource: { opacity: 0.4 },
  marker: { position: "absolute", width: 0, height: 0 },
  edge: { position: "absolute", left: 0, top: 6, bottom: 6, width: 3, borderRadius: 2 },
  gapLine: { position: "absolute", right: 8, top: 0, height: 3, borderRadius: 2 },
  toggle: { width: 28, height: 44, alignItems: "center", justifyContent: "center" },
  chevronOpen: { transform: [{ rotate: "90deg" }] },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingVertical: 6,
    borderRadius: 6,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 10, fontWeight: "700" },
  icon: { width: 18, alignItems: "center" },
  text: { flex: 1, minWidth: 0 },
  label: { fontSize: 15, lineHeight: 20 },
  path: { fontSize: 12 },
  count: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1, marginRight: 2 },
  countText: { fontSize: 12, fontVariant: ["tabular-nums"] },
  rename: { borderWidth: 1, paddingHorizontal: 8, paddingVertical: 4, fontSize: 15 },
  reply: { paddingRight: 12, paddingVertical: 8, gap: 6 },
  replyButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 },
});
