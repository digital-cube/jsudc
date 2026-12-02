// The add / edit field form on a phone (spec 2026-11-30 §5.5, React Native 17/19): the web's
// `FieldFormDialog` as a full-screen sheet, over the same `fieldForm` helpers of
// `@jsudc/react/headless` (the draft, `nameProblem` checked as the user types, `validateDraft` on
// submit, `draftToFieldDef`, `suggestName` from the EN label). The name and type are locked on
// edit. Nothing is sent while the draft has a problem; what the server still refuses is shown in
// the form, by the submit button (above the keyboard), and the form stays open.
import {
  type FieldDef,
  type FieldType,
  isUdcError,
  type SchemaDoc,
  type SchemaPosition,
} from "@jsudc/core";
import {
  type DraftErrors,
  draftFromDef,
  draftToFieldDef,
  emptyDraft,
  type FieldDraft,
  FORM_TYPES,
  nameProblem,
  suggestName,
  typeControls,
  validateDraft,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { AlertTriangleIcon, ChevronDownIcon, LockIcon } from "lucide-react-native";
import { type ReactNode, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNativeUiKit } from "../kit/context.js";
import { MIN_TOUCH } from "../kit/types.js";
import { useScreenInsets } from "../platform/insets.js";
import { useSheetKeyboardOffset } from "../platform/keyboard.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { positionNote } from "./model.js";
import { TagInput } from "./TagInput.js";

/** What the form opens on: a new field at a position, or an existing one. */
export type FieldFormTarget =
  | { mode: "add"; position: SchemaPosition }
  | { mode: "edit"; field: string };

/** What saving does: the Fields screen passes its editor's `add` / `update`. */
export interface FieldFormSave {
  add: (name: string, fielddef: FieldDef, position: SchemaPosition) => Promise<unknown>;
  update: (name: string, fielddef: FieldDef) => Promise<unknown>;
}

/**
 * The field form, a full-screen sheet while `target` is set. `schema` is `describe`'s: the active
 * fields, against which a new name is checked.
 */
export function FieldForm(props: {
  target: FieldFormTarget | null;
  schema: SchemaDoc;
  save: FieldFormSave;
  fieldLabel: (field: string) => string;
  onSaved: (name: string, label: string) => void;
  onCancel: () => void;
}) {
  const { target } = props;
  return (
    <Modal
      visible={target !== null}
      animationType="slide"
      onRequestClose={props.onCancel}
      {...(Platform.OS === "ios" ? { presentationStyle: "pageSheet" as const } : {})}
    >
      {target ? (
        <FormBody
          key={target.mode === "add" ? `add:${JSON.stringify(target.position)}` : target.field}
          {...props}
          target={target}
        />
      ) : null}
    </Modal>
  );
}

function FormBody({
  target,
  schema,
  save,
  fieldLabel,
  onSaved,
  onCancel,
}: {
  target: FieldFormTarget;
  schema: SchemaDoc;
  save: FieldFormSave;
  fieldLabel: (field: string) => string;
  onSaved: (name: string, label: string) => void;
  onCancel: () => void;
}) {
  const { Button, Picker, Switch, TextField } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const insets = useScreenInsets();
  const sheetKeyboard = useSheetKeyboardOffset();
  const top = Platform.OS === "ios" ? 0 : insets.top;
  const scroll = useRef<ScrollViewInstance>(null);
  const mode = target.mode;
  const current = target.mode === "edit" ? schema.fields[target.field] : undefined;

  const [draft, setDraft] = useState<FieldDraft>(() =>
    target.mode === "edit" && current ? draftFromDef(target.field, current) : emptyDraft(),
  );
  const [nameTouched, setNameTouched] = useState(mode === "edit");
  const [attempted, setAttempted] = useState(false);
  const [pending, setPending] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [serverError, setServerError] = useState<{ code: string; message: string } | null>(null);

  const set = <K extends keyof FieldDraft>(key: K, v: FieldDraft[K]) => {
    setServerError(null);
    setDraft((d) => {
      const next = { ...d, [key]: v };
      if (key === "labelEn" && !nameTouched && mode === "add") next.name = suggestName(String(v));
      return next;
    });
  };

  const errors: DraftErrors = attempted ? validateDraft(draft, mode, schema) : {};
  // The name is checked live, as the user types; an empty one only after a submit.
  const liveName = draft.name ? nameProblem(draft.name, mode, schema) : null;
  const nameError = errors.name ?? liveName;
  const controls = typeControls(draft.type);
  const typeLabel = (type: string) => t("APP", `TYPE_${type}`);

  const submit = async () => {
    setAttempted(true);
    const problems = validateDraft(draft, mode, schema);
    if (Object.keys(problems).length) {
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setServerError(null);
    setPending(true);
    const fielddef = draftToFieldDef(draft, current);
    try {
      if (target.mode === "add") await save.add(draft.name, fielddef, target.position);
      else await save.update(target.field, fielddef);
      const label =
        (locale === "sr" ? draft.labelSr : draft.labelEn).trim() || draft.labelEn.trim();
      setPending(false);
      onSaved(draft.name, label || fieldLabel(draft.name));
    } catch (err) {
      setPending(false);
      setServerError(
        isUdcError(err)
          ? { code: err.code, message: err.message }
          : { code: "internal", message: err instanceof Error ? err.message : String(err) },
      );
    }
  };

  let note: string;
  if (target.mode === "add") {
    const pos = positionNote(target.position);
    note = t("APP", pos.term, pos.anchor ? { label: fieldLabel(pos.anchor) } : undefined);
  } else note = t("APP", "FORM_EDIT_BODY");

  const muted = { color: c.mutedForeground };
  const hint = (text: string) => <Text style={[styles.hint, muted]}>{text}</Text>;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      // On iOS a page sheet starts below the status bar: lifted by its top as well.
      {...sheetKeyboard}
      style={[styles.screen, { backgroundColor: c.background }]}
    >
      <View testID="field-form" style={[styles.screen, { paddingTop: top }]}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <View style={styles.headerSide}>
            <Button
              testID="field-form-cancel"
              variant="ghost"
              label={t("APP", "CANCEL")}
              disabled={pending}
              onPress={onCancel}
            />
          </View>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={[styles.title, { color: c.foreground, fontFamily: fontFamilyOf(theme, "sans") }]}
          >
            {mode === "add"
              ? t("APP", "FORM_ADD_TITLE")
              : t("APP", "FORM_EDIT_TITLE", { label: fieldLabel(draft.name) })}
          </Text>
          <View style={styles.headerSide} />
        </View>
        <ScrollView
          ref={scroll}
          testID={`field-form-${mode}`}
          style={styles.grow}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.body}
        >
          <Text testID="field-form-note" style={[styles.note, muted]}>
            {note}
          </Text>

          <View>
            <TextField
              testID="field-name"
              label={t("APP", "FORM_NAME")}
              value={draft.name}
              editable={mode === "add"}
              autoFocus={mode === "add"}
              autoCapitalize="none"
              autoCorrect={false}
              mono
              placeholder="website"
              error={nameError ? t("APP", nameError) : null}
              onChangeText={(v) => {
                setNameTouched(true);
                set("name", v);
              }}
            />
            {mode === "add" && !nameError ? hint(t("APP", "FORM_NAME_HINT")) : null}
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, muted]}>{t("APP", "FORM_TYPE")}</Text>
            <Pressable
              testID="field-type"
              accessibilityRole="button"
              accessibilityLabel={`${t("APP", "FORM_TYPE")}: ${typeLabel(draft.type)}`}
              accessibilityState={{ disabled: mode === "edit" }}
              disabled={mode === "edit"}
              onPress={() => setTypeOpen(true)}
              style={[
                styles.select,
                {
                  borderColor: c.input,
                  backgroundColor: mode === "edit" ? c.muted : c.surface,
                  borderRadius: theme.radius,
                },
              ]}
            >
              <Text
                style={[
                  styles.selectText,
                  { color: mode === "edit" ? c.mutedForeground : c.foreground },
                ]}
              >
                {typeLabel(draft.type)}
              </Text>
              <Text style={[styles.typeCode, muted, { fontFamily: fontFamilyOf(theme, "mono") }]}>
                {draft.type}
              </Text>
              {mode === "edit" ? (
                <LockIcon size={16} color={c.mutedForeground} />
              ) : (
                <ChevronDownIcon size={18} color={c.mutedForeground} />
              )}
            </Pressable>
            {mode === "edit" ? (
              <View testID="type-locked" style={styles.locked}>
                <LockIcon size={12} color={c.mutedForeground} />
                <Text style={[styles.hint, styles.grow, muted]}>
                  {t("APP", "FORM_TYPE_LOCKED")}
                </Text>
              </View>
            ) : null}
          </View>

          <TextField
            testID="field-label-en"
            label={`${t("APP", "FORM_LABEL_EN")} · EN`}
            value={draft.labelEn}
            placeholder="Website"
            onChangeText={(v) => set("labelEn", v)}
          />
          <TextField
            testID="field-label-sr"
            label={`${t("APP", "FORM_LABEL_SR")} · SR`}
            value={draft.labelSr}
            placeholder="Veb sajt"
            onChangeText={(v) => set("labelSr", v)}
          />

          {controls.length ? (
            <View>
              <TextField
                testID="field-length"
                label={t("APP", "FORM_LENGTH")}
                value={draft.length}
                keyboardType="numeric"
                error={errors.length ? t("APP", errors.length) : null}
                onChangeText={(v) => set("length", v)}
              />
              {errors.length ? null : hint(t("APP", "FORM_LENGTH_HINT"))}
            </View>
          ) : null}
          {controls.range ? (
            <View style={styles.pair}>
              {(["min", "max"] as const).map((k) => (
                <View key={k} style={styles.grow}>
                  <TextField
                    testID={`field-${k}`}
                    label={t("APP", k === "min" ? "FORM_MIN" : "FORM_MAX")}
                    value={draft[k]}
                    placeholder={t("APP", "FORM_NO_LIMIT")}
                    keyboardType={draft.type === "decimal" ? "decimal-pad" : "numeric"}
                    error={errors[k] ? t("APP", errors[k]) : null}
                    onChangeText={(v) => set(k, v)}
                  />
                </View>
              ))}
            </View>
          ) : null}
          {controls.values ? (
            <View>
              <TagInput
                testID="field-values"
                label={t("APP", "FORM_VALUES")}
                value={draft.values}
                error={errors.values ? t("APP", errors.values) : null}
                onChange={(v) => set("values", v)}
              />
              {errors.values ? null : hint(t("APP", "FORM_VALUES_HINT"))}
            </View>
          ) : null}

          <View style={[styles.toggles, { borderColor: c.border, borderRadius: theme.radius }]}>
            <Toggle hint={t("APP", "FORM_REQUIRED_HINT")}>
              <Switch
                testID="field-required"
                label={t("APP", "FORM_REQUIRED")}
                value={draft.required}
                onValueChange={(v) => set("required", v)}
              />
            </Toggle>
            <Toggle hint={t("APP", "FORM_INDEX_HINT")}>
              <Switch
                testID="field-index"
                label={t("APP", "FORM_INDEX")}
                value={draft.index}
                onValueChange={(v) => set("index", v)}
              />
            </Toggle>
          </View>
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              borderTopColor: c.border,
              backgroundColor: c.surface,
              paddingBottom: 12 + insets.bottom,
            },
          ]}
        >
          {/* The refusal sits by the button that was pressed, above the keyboard: at the foot of
              the scrolling form it would be out of sight. */}
          {serverError ? (
            <View
              testID="field-form-error"
              accessibilityRole="alert"
              accessibilityLabel={`${t("APP", "FORM_SERVER_ERROR")}: ${serverError.message}`}
              accessibilityHint={serverError.code}
              style={[
                styles.serverError,
                {
                  borderColor: c.semDanger,
                  backgroundColor: c.semDangerBg,
                  borderRadius: theme.radius,
                },
              ]}
            >
              <AlertTriangleIcon size={16} color={c.semDanger} />
              <View style={styles.grow}>
                <Text style={[styles.serverTitle, { color: c.semDanger }]}>
                  {t("APP", "FORM_SERVER_ERROR")}
                </Text>
                <Text
                  testID="field-form-error-message"
                  style={[styles.hint, { color: c.semDanger }]}
                >
                  {serverError.message}
                </Text>
              </View>
            </View>
          ) : null}
          <Button
            testID="field-form-submit"
            variant="primary"
            label={mode === "add" ? t("APP", "FORM_ADD_SUBMIT") : t("APP", "SAVE")}
            loading={pending}
            onPress={() => void submit()}
          />
        </View>
      </View>
      <Picker
        testID="field-type-picker"
        open={typeOpen}
        onClose={() => setTypeOpen(false)}
        title={t("APP", "FORM_TYPE")}
        searchable={false}
        value={draft.type}
        options={(FORM_TYPES.includes(draft.type) ? FORM_TYPES : [draft.type, ...FORM_TYPES]).map(
          (type) => ({ value: type, label: typeLabel(type), description: type }),
        )}
        onSelect={(type: FieldType) => set("type", type)}
      />
    </KeyboardAvoidingView>
  );
}

function Toggle({ hint, children }: { hint: string; children: ReactNode }) {
  const c = useUdcTheme().colors;
  return (
    <View>
      {children}
      <Text style={[styles.hint, styles.toggleHint, { color: c.mutedForeground }]}>{hint}</Text>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: { flex: 1, alignItems: "flex-start" },
  title: { flex: 2, fontSize: 18, fontWeight: "700", textAlign: "center" },
  body: { padding: 16, paddingBottom: 32, gap: 16 },
  note: { fontSize: 14 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: "500" },
  hint: { fontSize: 12, marginTop: 4 },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: MIN_TOUCH,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  selectText: { flex: 1, fontSize: 16 },
  typeCode: { fontSize: 12 },
  locked: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  pair: { flexDirection: "row", gap: 12 },
  toggles: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 4, gap: 4 },
  toggleHint: { marginTop: -6, marginBottom: 6 },
  serverError: { flexDirection: "row", gap: 8, borderWidth: 1, padding: 12 },
  serverTitle: { fontSize: 14, fontWeight: "600" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
});
