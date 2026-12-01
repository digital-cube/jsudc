// The Fields screen (spec 2026-11-30 §5.5, React Native 17/19): on the web the schema is edited
// from a kebab on each column header and a trailing "+"; a phone has no room for either, so the same
// operations get a screen of their own. The collection's fields in order, each with its type and
// flags (required, indexed, pinned, system), a soft-deleted one struck through; "Add" at the end, or
// before / after a field from that field's menu; a tap edits a field; "Delete" soft-deletes it after
// a confirmation. The results are toasts with the web's messages, and each edit refetches
// `describe` and the lists, so the view under the screen follows the new schema revision.
import type { ColumnConfig, SchemaDoc } from "@jsudc/core";
import { useI18n } from "@jsudc/react/i18n";
import {
  ArrowLeftToLineIcon,
  ArrowRightToLineIcon,
  ChevronLeftIcon,
  EllipsisIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react-native";
import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { UdcToastOutlet, useToast } from "../kit/feedback.js";
import { type KitTone, type MenuItem, MIN_TOUCH } from "../kit/types.js";
import { useScreenInsets } from "../platform/insets.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { FieldForm, type FieldFormTarget } from "./FieldForm.js";
import { type FieldRow, fieldRows } from "./model.js";
import { useFieldsEditor } from "./useFieldsEditor.js";

/** @experimental may change until `@jsudc/react-native` ships. */
export interface FieldsScreenProps {
  open: boolean;
  onClose: () => void;
  collection: string;
  /** `describe`'s schema (the active fields). */
  schema: SchemaDoc;
  /** The view's columns: which fields are pinned. */
  columns?: readonly Pick<ColumnConfig, "field" | "pin">[];
  /** The collection's title, in the header. */
  title: string;
  /** A field's label in the locale in effect. */
  fieldLabel: (field: string) => string;
}

/**
 * The collection's fields and the schema edits, a full-screen sheet. `UdcDataView` opens it from
 * "Fields" in its "⋯" menu when the schema may be edited; a host may mount it on its own.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function FieldsScreen(props: FieldsScreenProps) {
  return (
    <Modal
      visible={props.open}
      animationType="slide"
      onRequestClose={props.onClose}
      {...(Platform.OS === "ios" ? { presentationStyle: "pageSheet" as const } : {})}
    >
      {props.open ? <ScreenBody {...props} /> : null}
    </Modal>
  );
}

function ScreenBody({
  onClose,
  collection,
  schema,
  columns,
  title,
  fieldLabel,
}: FieldsScreenProps) {
  const { Button, Dialog, IconButton, Menu } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  const insets = useScreenInsets();
  const top = Platform.OS === "ios" ? 0 : insets.top;
  const editor = useFieldsEditor(collection, schema);
  const rows = editor.listed ? fieldRows(editor.listed, columns) : [];
  const [form, setForm] = useState<FieldFormTarget | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deleteFor, setDeleteFor] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const notify = (message: string, tone: KitTone) => toast.show({ message, tone });
  const remove = async (field: string) => {
    const label = fieldLabel(field);
    try {
      await editor.softDelete(field);
      notify(t("APP", "TOAST_DELETED", { label }), "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), "danger");
    }
  };

  const menuItems: MenuItem[] = menuFor
    ? [
        {
          key: "add-before",
          label: t("APP", "COL_ADD_BEFORE"),
          icon: ArrowLeftToLineIcon,
          onPress: () => setForm({ mode: "add", position: { where: "before", anchor: menuFor } }),
        },
        {
          key: "add-after",
          label: t("APP", "COL_ADD_AFTER"),
          icon: ArrowRightToLineIcon,
          onPress: () => setForm({ mode: "add", position: { where: "after", anchor: menuFor } }),
        },
        {
          key: "edit",
          label: t("APP", "COL_EDIT"),
          icon: PencilIcon,
          onPress: () => setForm({ mode: "edit", field: menuFor }),
        },
        {
          key: "delete",
          label: t("APP", "COL_DELETE"),
          icon: Trash2Icon,
          destructive: true,
          onPress: () => setDeleteFor(menuFor),
        },
      ]
    : [];
  const deleteLabel = deleteFor ? fieldLabel(deleteFor) : "";
  const anyDeleted = rows.some((r) => r.deleted);

  return (
    <View
      testID="fields-screen"
      style={[styles.screen, { backgroundColor: c.background, paddingTop: top }]}
    >
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <IconButton
          testID="fields-close"
          icon={ChevronLeftIcon}
          label={kt("CLOSE")}
          variant="ghost"
          onPress={onClose}
        />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
        >
          {kt("FIELDS_TITLE", { title })}
        </Text>
        <Button
          testID="fields-add"
          variant="ghost"
          icon={PlusIcon}
          label={kt("FIELDS_ADD")}
          accessibilityLabel={t("APP", "COL_ADD")}
          onPress={() => setForm({ mode: "add", position: { where: "end" } })}
        />
      </View>
      <ScrollView
        testID="fields-list"
        style={styles.grow}
        contentContainerStyle={{ paddingBottom: 12 }}
      >
        {rows.map((row) => (
          <FieldLine
            key={row.name}
            row={row}
            label={fieldLabel(row.name)}
            isNew={row.name === added}
            onEdit={() => setForm({ mode: "edit", field: row.name })}
            onMenu={() => setMenuFor(row.name)}
          />
        ))}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: c.border, paddingBottom: 8 + insets.bottom }]}>
        {anyDeleted ? (
          <Text style={[styles.footerText, { color: c.mutedForeground }]}>
            {kt("FIELDS_DELETED_NOTE")}
          </Text>
        ) : null}
        <Text testID="fields-revision" style={[styles.footerText, { color: c.mutedForeground }]}>
          {kt("FIELDS_REVISION", { version: editor.listed?.version ?? schema.version })}
        </Text>
      </View>

      <Menu
        testID="field-menu"
        open={menuFor !== null}
        onClose={() => setMenuFor(null)}
        {...(menuFor ? { title: fieldLabel(menuFor) } : {})}
        items={menuItems}
      />
      <Dialog
        testID="delete-field"
        open={deleteFor !== null}
        title={t("APP", "DELETE_TITLE", { label: deleteLabel })}
        message={`${t("APP", "DELETE_BODY")}\n\n${t("APP", "DELETE_FIELD_NAME")} ${deleteFor ?? ""}`}
        confirmLabel={t("APP", "DELETE_CONFIRM")}
        destructive
        onCancel={() => setDeleteFor(null)}
        onConfirm={() => {
          const field = deleteFor;
          setDeleteFor(null);
          if (field) void remove(field);
        }}
      />
      <FieldForm
        target={form}
        schema={schema}
        save={editor}
        fieldLabel={fieldLabel}
        onCancel={() => setForm(null)}
        onSaved={(name, label) => {
          const adding = form?.mode === "add";
          setForm(null);
          if (adding) setAdded(name);
          notify(t("APP", adding ? "TOAST_ADDED" : "TOAST_UPDATED", { label }), "success");
        }}
      />
      <UdcToastOutlet />
    </View>
  );
}

function FieldLine({
  row,
  label,
  isNew,
  onEdit,
  onMenu,
}: {
  row: FieldRow;
  label: string;
  isNew: boolean;
  onEdit: () => void;
  onMenu: () => void;
}) {
  const { IconButton } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const kt = useKitT();
  const flags = [
    t("APP", `TYPE_${row.type}`),
    row.required ? kt("FIELD_REQUIRED") : null,
    row.indexed ? kt("FIELD_INDEXED") : null,
    row.pinned ? kt("FIELD_PINNED") : null,
    row.deleted ? kt("FIELD_DELETED") : null,
  ].filter((x): x is string => x !== null);
  const badge = row.deleted
    ? { text: kt("FIELD_DELETED"), color: c.semDanger, bg: c.semDangerBg, id: "deleted" }
    : isNew
      ? { text: kt("FIELD_NEW"), color: c.semSuccess, bg: c.semSuccessBg, id: "new" }
      : row.system
        ? { text: kt("FIELD_SYSTEM"), color: c.semInfo, bg: c.semInfoBg, id: "system" }
        : null;
  const struck = row.deleted ? ({ textDecorationLine: "line-through" } as const) : null;
  return (
    <View
      style={[
        styles.line,
        { borderBottomColor: c.border, backgroundColor: isNew ? c.selected : "transparent" },
      ]}
    >
      <Pressable
        testID={`field-row-${row.name}`}
        accessibilityRole="button"
        accessibilityLabel={`${label} (${row.name}): ${flags.join(", ")}`}
        accessibilityState={{ disabled: row.deleted }}
        disabled={row.deleted}
        onPress={onEdit}
        style={({ pressed }) => [
          styles.lineMain,
          { backgroundColor: pressed ? c.hover : "transparent" },
        ]}
      >
        <View style={styles.grow}>
          <View style={styles.nameRow}>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                struck,
                {
                  color: row.deleted ? c.mutedForeground : c.foreground,
                  fontFamily: fontFamilyOf(theme, "sans"),
                },
              ]}
            >
              {label}
            </Text>
            {row.required ? (
              <Text
                testID={`field-required-${row.name}`}
                style={[styles.label, { color: c.semDanger }]}
              >
                *
              </Text>
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.name,
                struck,
                { color: c.mutedForeground, fontFamily: fontFamilyOf(theme, "mono") },
              ]}
            >
              {row.name}
            </Text>
          </View>
          <Text
            testID={`field-flags-${row.name}`}
            numberOfLines={1}
            style={[styles.flags, { color: c.mutedForeground }]}
          >
            {flags.join(" · ")}
          </Text>
        </View>
        {badge ? (
          <Text
            testID={`field-${badge.id}-${row.name}`}
            style={[
              styles.badge,
              { color: badge.color, backgroundColor: badge.bg, borderRadius: theme.radius },
            ]}
          >
            {badge.text}
          </Text>
        ) : null}
      </Pressable>
      {row.deleted ? (
        <View style={styles.moreSpace} />
      ) : (
        <IconButton
          testID={`field-more-${row.name}`}
          icon={EllipsisIcon}
          label={t("APP", "COL_MENU", { label })}
          variant="ghost"
          onPress={onMenu}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
    minHeight: 56,
    gap: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1, fontSize: 18, fontWeight: "700" },
  line: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingRight: 4,
  },
  lineMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 60,
    paddingLeft: 16,
    paddingVertical: 8,
  },
  nameRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  label: { fontSize: 16, fontWeight: "600", flexShrink: 1 },
  name: { fontSize: 12, flexShrink: 1 },
  flags: { fontSize: 13, marginTop: 2 },
  badge: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: "hidden",
  },
  moreSpace: { width: MIN_TOUCH },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 2,
  },
  footerText: { fontSize: 12, textAlign: "center" },
});
