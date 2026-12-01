// A row's fields as label and value (React Native 9/19, spec 2026-11-30 §5.3): a field that
// edits has the editor of its type (`FieldEditor`), any other is drawn by `CellValue` as the
// table draws it (a lookup with its `extra_fields` as the second line). A problem with a field
// shows under it. The record sheet draws it; the calendar's event detail (12/19) and the map's
// card (14/19) draw fields the same way.
import type { FieldDef, Row } from "@jsudc/core";
import { editorKind, LookupBatchContext, useLookupBatch } from "@jsudc/react/headless";
import { tableSection, useI18n } from "@jsudc/react/i18n";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CellValue } from "../cells/CellValue.js";
import { fontFamilyOf, useUdcTheme } from "../theme/theme.js";
import { FieldEditor } from "./editors.js";
import { initialDraft, type RecordDraft, type RecordField } from "./model.js";

/** The editors that draw their field's label themselves. */
const OWN_LABEL: ReadonlySet<string> = new Set(["checkbox", "date", "datetime"]);

/** @experimental may change until `@jsudc/react-native` ships. */
export interface RecordFieldsProps {
  collection: string;
  /** The fields, in order (`recordFields(describe)`). */
  fields: readonly RecordField[];
  row: Row;
  /** The drafts of the fields edited so far; a field without one shows the row's value. */
  drafts?: Readonly<Record<string, RecordDraft>>;
  onChange?: (field: string, draft: RecordDraft) => void;
  /** A message under a field (a value that is not one, the server's validation). */
  errors?: Readonly<Record<string, string>>;
  /** The editors are disabled (a save is under way). */
  disabled?: boolean;
  /** The field whose editor takes the focus (or opens its picker) on mount. */
  focus?: string | null;
  /** Where each field sits in the list, dp from its top: to scroll the focused one into view. */
  onFieldLayout?: (field: string, y: number) => void;
}

/**
 * The fields of one row, each as a label over its value or its editor.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function RecordFields({
  collection,
  fields,
  row,
  drafts = {},
  onChange,
  errors = {},
  disabled = false,
  focus = null,
  onFieldLayout,
}: RecordFieldsProps) {
  const { t } = useI18n();
  const theme = useUdcTheme();
  const c = theme.colors;
  const sans = fontFamilyOf(theme, "sans");
  const section = tableSection(collection);
  // One lookup batch for the row's lookup fields, not one request per field.
  const batch = useMemo(() => {
    const defs: Record<string, FieldDef> = {};
    for (const f of fields) if (f.def) defs[f.field] = f.def;
    return { schema: { fields: defs }, names: fields.map((f) => f.field) };
  }, [fields]);
  const rows = useMemo(() => [row], [row]);
  const lookups = useLookupBatch(rows, batch.schema, batch.names);

  return (
    <LookupBatchContext.Provider value={lookups}>
      <View testID="record-fields" style={styles.list}>
        {fields.map((f) => {
          const label = t(section, f.field);
          const error = errors[f.field];
          const edits = f.editable && onChange !== undefined;
          // A switch and the date pickers carry their label themselves.
          const ownLabel = edits && OWN_LABEL.has(editorKind(f.def));
          return (
            <View
              key={f.field}
              testID={`record-field-${f.field}`}
              style={styles.field}
              onLayout={
                onFieldLayout ? (e) => onFieldLayout(f.field, e.nativeEvent.layout.y) : undefined
              }
            >
              {ownLabel ? null : (
                <View style={styles.labelRow}>
                  <Text
                    style={[
                      styles.label,
                      { color: error ? c.semDanger : c.mutedForeground, fontFamily: sans },
                    ]}
                  >
                    {label}
                  </Text>
                  {edits && f.def?.required ? (
                    <Text style={[styles.label, { color: c.semDanger }]}>*</Text>
                  ) : null}
                </View>
              )}
              {edits ? (
                <FieldEditor
                  field={f.field}
                  def={f.def}
                  label={label}
                  draft={drafts[f.field] ?? initialDraft(row[f.field], f.def)}
                  onChange={(d) => onChange?.(f.field, d)}
                  disabled={disabled}
                  autoFocus={focus === f.field}
                />
              ) : (
                <View testID={`record-value-${f.field}`} style={styles.value}>
                  <CellValue
                    value={row[f.field]}
                    column={{ ...f.config, align: undefined }}
                    def={f.def}
                    row={row}
                    collection={collection}
                    surface="card"
                    lookupExtras
                  />
                </View>
              )}
              {error ? (
                <Text
                  testID={`record-error-${f.field}`}
                  accessibilityRole="alert"
                  style={[styles.error, { color: c.semDanger, fontFamily: sans }]}
                >
                  {error}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </LookupBatchContext.Provider>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  field: { gap: 6 },
  labelRow: { flexDirection: "row", gap: 2 },
  label: { fontSize: 13, fontWeight: "600" },
  value: { minHeight: 24, justifyContent: "center" },
  error: { fontSize: 13, fontWeight: "500" },
});
