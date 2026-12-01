// The record sheet's model without its components (React Native 9/19, spec 2026-11-30 §5.3,
// §8.3): which columns it lists and which of them edit, what an editor starts from, the patch of
// what changed (headless' `editorKind`, `toEditorValue`, `fromEditorValue`, `sameValue`), the
// problems a refused save carries per field (`fieldProblem`), and a datetime's wall time in the
// chosen zone for the platform's picker, which knows only the device's.
import {
  type ColumnConfig,
  type DescribeResponse,
  type FieldDef,
  isUdcError,
  type Row,
  type UdcError,
} from "@jsudc/core";
import {
  type EditorRaw,
  editorKind,
  fieldProblem,
  fromEditorValue,
  sameValue,
  toEditorValue,
  zonedParts,
  zonedToInstant,
} from "@jsudc/react/headless";

/** One field of the sheet: its column, its definition, and whether it edits. */
export interface RecordField {
  field: string;
  config: ColumnConfig;
  def: FieldDef | undefined;
  editable: boolean;
}

/** What an editor holds: the input's text or switch state, or a picked value (lookup, datetime). */
export type RecordDraft = EditorRaw;

type DescribeLike = Pick<DescribeResponse, "view" | "schema" | "capabilities">;

/**
 * Whether a column edits: the source mutates, the column says `editable: true`, and its field is
 * in the schema (and not soft-deleted). The web's table asks the same.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function isEditableColumn(describe: DescribeLike, config: ColumnConfig): boolean {
  const def = describe.schema.fields[config.field];
  return (
    describe.capabilities.mutate === true &&
    config.editable === true &&
    def !== undefined &&
    def.deleted !== true
  );
}

/**
 * The fields the sheet lists: the view's visible columns, in their order, one per field
 * (soft-deleted fields and `hidden: true` columns left out; `hide_below` is the table's width
 * rule and does not apply to a sheet).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function recordFields(describe: DescribeLike): RecordField[] {
  const seen = new Set<string>();
  const out: RecordField[] = [];
  for (const config of describe.view.columns) {
    const def = describe.schema.fields[config.field];
    if (def?.deleted === true || (config as { hidden?: unknown }).hidden === true) continue;
    if (seen.has(config.field)) continue;
    seen.add(config.field);
    out.push({ field: config.field, config, def, editable: isEditableColumn(describe, config) });
  }
  return out;
}

/**
 * What a field's editor starts from: the input's text (`toEditorValue`), the switch's state, or
 * the stored value itself (`{picked}`) for a lookup and a datetime, whose editors pick a value
 * rather than type it.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function initialDraft(value: unknown, def: FieldDef | undefined): RecordDraft {
  const kind = editorKind(def);
  if (kind === "lookup" || kind === "datetime") return { picked: value ?? null };
  return toEditorValue(value, kind);
}

const capitalize = (s: string) => (s ? s[0]?.toUpperCase() + s.slice(1) : s);

/**
 * The patch a save sends: each edited field whose value differs from the row's (`sameValue`),
 * as `fromEditorValue` reads it; and the fields whose input is not a value yet ("must be a
 * number"), with the message to show under them.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function recordPatch(
  row: Row,
  drafts: Readonly<Record<string, RecordDraft>>,
  describe: Pick<DescribeResponse, "schema">,
): { patch: Record<string, unknown>; errors: Record<string, string> } {
  const patch: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const [field, raw] of Object.entries(drafts)) {
    const def = describe.schema.fields[field];
    const parsed = fromEditorValue(raw, editorKind(def), def);
    if ("error" in parsed) {
      errors[field] = capitalize(parsed.error);
      continue;
    }
    if (!sameValue(parsed.value, row[field])) patch[field] = parsed.value;
  }
  return { patch, errors };
}

/**
 * The messages a refused save shows under its fields: a `validation_error`'s problem for each
 * field it names (`fieldProblem`); when it names none of `fields`, its message under the first.
 * Empty for any other error.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function saveProblems(err: unknown, fields: readonly string[]): Record<string, string> {
  if (!isUdcError(err) || err.code !== "validation_error") return {};
  const out: Record<string, string> = {};
  const problems = (err as UdcError).details?.problems;
  const named = new Set(
    Array.isArray(problems)
      ? problems
          .map((p) => (p && typeof p === "object" ? (p as { field?: unknown }).field : undefined))
          .filter((f): f is string => typeof f === "string")
      : [],
  );
  for (const f of fields) {
    if (named.has(f)) out[f] = capitalize(fieldProblem(err as UdcError, f));
  }
  const first = fields[0];
  if (Object.keys(out).length === 0 && first !== undefined) out[first] = capitalize(err.message);
  return out;
}

/**
 * A stored datetime as the platform picker's `Date`: a device-local `Date` whose wall time is the
 * instant's wall time in `timeZone`. `null` for a blank or unreadable value.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function wallDate(value: unknown, timeZone: string): Date | null {
  if (typeof value !== "string" || value === "") return null;
  const at = Date.parse(value);
  if (Number.isNaN(at)) return null;
  const p = zonedParts(at, timeZone);
  return new Date(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss);
}

/**
 * The picker's `Date` back to the instant it names, its wall time read in `timeZone`, as an ISO
 * string in UTC (what the web's datetime editor stores).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function wallDateIso(date: Date, timeZone: string): string {
  const at = zonedToInstant(
    {
      y: date.getFullYear(),
      m: date.getMonth() + 1,
      d: date.getDate(),
      hh: date.getHours(),
      mm: date.getMinutes(),
    },
    timeZone,
  );
  return new Date(at).toISOString();
}
