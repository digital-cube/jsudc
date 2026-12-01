// The Fields screen's model (spec 2026-11-30 §5.5, React Native 17/19), without a component: the
// rows it lists and the position note of the add form. The form's own rules are `fieldForm` of
// `@jsudc/react/headless`, the web's, unchanged.
import type { ColumnConfig, FieldDef, FieldType, SchemaDoc, SchemaPosition } from "@jsudc/core";

/** One line of the Fields screen. */
export interface FieldRow {
  name: string;
  def: FieldDef;
  type: FieldType;
  required: boolean;
  indexed: boolean;
  /** The view pins its column (left or right). */
  pinned: boolean;
  /** Named in the schema's `core_fields`. */
  system: boolean;
  /** Soft-deleted: listed struck through, no longer editable. */
  deleted: boolean;
}

/** The schema's fields in their order: `field_order` first, then any it leaves out. */
export function fieldOrder(schema: Pick<SchemaDoc, "fields" | "field_order">): string[] {
  const listed = (schema.field_order ?? []).filter((f) => Object.hasOwn(schema.fields, f));
  const seen = new Set(listed);
  return [...listed, ...Object.keys(schema.fields).filter((f) => !seen.has(f))];
}

/**
 * The schema the Fields screen lists: `describe`'s (the active fields; describe leaves the
 * soft-deleted ones out) with the soft-deleted fields of `answered` — the last schema a schema edit
 * answered, which still carries them, flagged `deleted` — put back where that answer orders them.
 */
export function withDeletedFields(
  active: SchemaDoc,
  answered: SchemaDoc | null | undefined,
): SchemaDoc {
  if (!answered) return active;
  const gone = Object.entries(answered.fields).filter(
    ([name, def]) => def.deleted === true && !Object.hasOwn(active.fields, name),
  );
  if (gone.length === 0) return active;
  const fields: Record<string, FieldDef> = { ...active.fields };
  for (const [name, def] of gone) fields[name] = def;
  const order = fieldOrder(active);
  const answerOrder = fieldOrder(answered);
  for (const [name] of gone) {
    // After the nearest field before it in the answer's order that is already listed.
    const at = answerOrder.indexOf(name);
    let after = -1;
    for (let i = at - 1; i >= 0; i--) {
      const j = order.indexOf(answerOrder[i] as string);
      if (j >= 0) {
        after = j;
        break;
      }
    }
    order.splice(after + 1, 0, name);
  }
  return { ...active, fields, field_order: order };
}

/** The rows of the Fields screen, in the schema's order. */
export function fieldRows(
  schema: SchemaDoc,
  columns: readonly Pick<ColumnConfig, "field" | "pin">[] = [],
): FieldRow[] {
  const pinned = new Set(columns.filter((c) => c.pin).map((c) => c.field));
  const core = new Set(schema.core_fields ?? []);
  return fieldOrder(schema).map((name) => {
    const def = schema.fields[name] as FieldDef;
    return {
      name,
      def,
      type: def.type,
      required: def.required === true,
      indexed: def.index === true,
      pinned: pinned.has(name),
      system: core.has(name),
      deleted: def.deleted === true,
    };
  });
}

/** Which position note the add form shows: the web's `FORM_POS_*` term and its anchor. */
export function positionNote(position: SchemaPosition): {
  term: "FORM_POS_END" | "FORM_POS_BEFORE" | "FORM_POS_AFTER";
  anchor: string | null;
} {
  if (position.where === "end" || !position.anchor) return { term: "FORM_POS_END", anchor: null };
  return {
    term: position.where === "before" ? "FORM_POS_BEFORE" : "FORM_POS_AFTER",
    anchor: position.anchor,
  };
}

/** A tag input's text split into values: commas and new lines separate, blanks are dropped. */
export function splitValues(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** `values` with `more` added, each once, in order. */
export function addValues(values: readonly string[], more: readonly string[]): string[] {
  const out = [...values];
  for (const v of more) if (!out.includes(v)) out.push(v);
  return out;
}
