// The record sheet (React Native 9/19, spec 2026-11-30 §5.3, §8.3): a native addition, since the
// web edits in table cells. A bottom sheet over one row: the view's visible columns as label and
// value (`RecordFields`), the editable ones with their editors. Save sends only the changed
// fields (`recordPatch`) with `expected_version`, through `useUdcMutate`, which patches the
// cached lists at once and puts them back if the server says no. A validation error shows under
// its field and keeps the sheet open; a version conflict shows the web's toast, and the sheet
// the row as it is now; `busy` and any other failure are toasts with the web's words.
import {
  type DescribeResponse,
  isUdcError,
  isVersionConflict,
  lookupOf,
  type Row,
} from "@jsudc/core";
import {
  busyMessage,
  displayText,
  renderKind,
  useTimezone,
  useUdcClient,
  useUdcMutate,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScrollViewInstance } from "react-native";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import {
  type RecordDraft,
  type RecordField,
  recordFields,
  recordPatch,
  saveProblems,
} from "./model.js";
import { RecordFields } from "./RecordFields.js";

export interface RecordEditor {
  /** The row the sheet edits: as opened, then as each save or conflict left it. */
  row: Row;
  drafts: Readonly<Record<string, RecordDraft>>;
  errors: Readonly<Record<string, string>>;
  saving: boolean;
  /** Whether any draft differs from the row. */
  dirty: boolean;
  setDraft: (field: string, draft: RecordDraft) => void;
  /** Save the changed fields; `true` when nothing is left to save (saved, or nothing changed). */
  save: () => Promise<boolean>;
}

/** What a surface may add to `useRecordEditor`'s save. */
export interface RecordEditorOptions {
  /**
   * Asked with the changed fields before they are sent (the calendar asks its host's
   * `beforeChange`): a patch is sent in their place, `false` sends nothing and drops the edits
   * (`save` answers `false`), `"handled"` sends nothing and drops them (`save` answers `true`).
   * A rejection is a failed save.
   */
  beforeSave?:
    | ((patch: Record<string, unknown>) => Promise<Record<string, unknown> | false | "handled">)
    | undefined;
}

/**
 * The editing state of one row and its save: the drafts, the problems under the fields, and the
 * save paths (validation, conflict, busy, failure) of the record sheet. A surface that draws its
 * own frame around `RecordFields` (the calendar's detail, the map's card) uses it as the sheet
 * does.
 */
export function useRecordEditor(
  collection: string,
  describe: Pick<DescribeResponse, "schema">,
  initial: Row,
  options: RecordEditorOptions = {},
): RecordEditor {
  const { beforeSave } = options;
  const client = useUdcClient();
  const mutate = useUdcMutate(collection);
  const toast = useToast();
  const { t } = useI18n();
  const [row, setRow] = useState(initial);
  const [drafts, setDrafts] = useState<Record<string, RecordDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Another row opened in the same sheet starts over.
  const opened = useRef(initial.__meta.id);
  useEffect(() => {
    if (opened.current === initial.__meta.id) return;
    opened.current = initial.__meta.id;
    setRow(initial);
    setDrafts({});
    setErrors({});
  }, [initial]);

  const setDraft = useCallback((field: string, draft: RecordDraft) => {
    setDrafts((d) => ({ ...d, [field]: draft }));
    setErrors((e) => {
      if (!(field in e)) return e;
      const { [field]: _, ...rest } = e;
      return rest;
    });
  }, []);

  const { patch, errors: parseErrors } = useMemo(
    () => recordPatch(row, drafts, describe),
    [row, drafts, describe],
  );
  const dirty = Object.keys(patch).length > 0 || Object.keys(parseErrors).length > 0;

  const save = async (): Promise<boolean> => {
    if (saving) return false;
    if (Object.keys(parseErrors).length > 0) {
      setErrors(parseErrors);
      return false;
    }
    const fields = Object.keys(patch);
    if (fields.length === 0) return true;
    setSaving(true);
    try {
      let send: Record<string, unknown> = patch;
      if (beforeSave) {
        const answer = await beforeSave(patch);
        if (answer === false || answer === "handled") {
          setDrafts({});
          setErrors({});
          return answer === "handled";
        }
        send = answer;
      }
      const res = await mutate.mutateAsync({
        op: "update",
        id: row.__meta.id,
        row: send,
        expected_version: row.__meta.version,
      });
      setRow(res.row);
      setDrafts({});
      setErrors({});
      return true;
    } catch (err) {
      if (isUdcError(err) && err.code === "validation_error") {
        setErrors(saveProblems(err, fields));
        return false;
      }
      const busy = busyMessage(err, t);
      if (busy) {
        toast.show({ message: `${busy.title}: ${busy.description}`, tone: "warning" });
        return false;
      }
      if (isVersionConflict(err)) {
        toast.show({
          message: `${t("APP", "CONFLICT_TITLE")}: ${t("APP", "CONFLICT_BODY")}`,
          tone: "warning",
        });
        // The row as it is now; the edits made on the old one are dropped, as on the web.
        try {
          const fresh = await client.read(collection, row.__meta.id);
          setRow(fresh.row);
        } catch {
          // The lists refetch after the call anyway; the sheet keeps what it had.
        }
        setDrafts({});
        setErrors({});
        return false;
      }
      toast.show({
        message: `${t("APP", "SAVE_FAILED")}: ${err instanceof Error ? err.message : String(err)}`,
        tone: "danger",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { row, drafts, errors, saving, dirty, setDraft, save };
}

export interface RecordSheetProps {
  open: boolean;
  onClose: () => void;
  collection: string;
  describe: DescribeResponse;
  row: Row;
  /** Open on this field: its editor takes the focus (or opens its picker), scrolled into view. */
  focusField?: string | null;
}

/**
 * The record sheet of one row: every visible column, the editable ones editable, Save / Cancel.
 */
export function RecordSheet(props: RecordSheetProps) {
  // A sheet per opening: the drafts of the last one are not carried over.
  if (!props.open) return null;
  return <OpenRecordSheet {...props} />;
}

function OpenRecordSheet({
  onClose,
  collection,
  describe,
  row: initial,
  focusField = null,
}: RecordSheetProps) {
  const { Sheet, Button } = useNativeUiKit();
  const { t } = useI18n();
  const kt = useKitT();
  const fields = useMemo(() => recordFields(describe), [describe]);
  const editor = useRecordEditor(collection, describe, initial);
  const editable = fields.some((f) => f.editable);
  const title = useRecordTitle(describe, editor.row, fields);
  const scroll = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(false);

  const onFieldLayout = (field: string, y: number) => {
    if (field !== focusField || scrolled.current) return;
    scrolled.current = true;
    scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
  };

  return (
    <Sheet
      testID="record-sheet"
      open
      onClose={onClose}
      title={title}
      maxHeight={0.92}
      scrollRef={scroll}
      footer={
        editable ? (
          <>
            <Button
              testID="record-cancel"
              variant="ghost"
              label={t("APP", "CANCEL")}
              onPress={onClose}
            />
            <Button
              testID="record-save"
              variant="primary"
              label={t("APP", "SAVE")}
              loading={editor.saving}
              disabled={!editor.dirty}
              onPress={async () => {
                if (await editor.save()) onClose();
              }}
            />
          </>
        ) : (
          <Button testID="record-close" variant="primary" label={kt("CLOSE")} onPress={onClose} />
        )
      }
    >
      <RecordFields
        collection={collection}
        fields={fields}
        row={editor.row}
        drafts={editor.drafts}
        onChange={editor.setDraft}
        errors={editor.errors}
        disabled={editor.saving}
        focus={focusField}
        onFieldLayout={onFieldLayout}
      />
    </Sheet>
  );
}

/**
 * What a row is called: its card title (`card_options.title_field`), else its first column, as
 * the view draws it; "Record" when that is blank or not text.
 */
export function useRecordTitle(
  describe: Pick<DescribeResponse, "view" | "schema">,
  row: Row,
  fields: readonly RecordField[],
): string {
  const { locale, intlLocale, datePatterns } = useI18n();
  const { timeZone } = useTimezone();
  const kt = useKitT();
  const name =
    (describe.view.card_options as { title_field?: string } | undefined)?.title_field ??
    fields[0]?.field;
  const config = describe.view.columns.find((c) => c.field === name) ?? { field: name ?? "" };
  const def = name ? describe.schema.fields[name] : undefined;
  const v = name ? row[name] : undefined;
  if ((typeof v !== "string" && typeof v !== "number") || lookupOf(def)) return kt("RECORD");
  const text = displayText(
    v,
    config,
    renderKind(config, def),
    locale,
    intlLocale,
    timeZone,
    datePatterns,
  );
  return text || kt("RECORD");
}
