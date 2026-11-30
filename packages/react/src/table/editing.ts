// Cell editing without its input (React Native 2/19, @experimental): which editor a field gets,
// what it shows for a stored value, the value it commits, and the message a validation error
// carries for one field. The web's `CellEditor` and the calendar's detail draw on these.
import { type FieldDef, lookupOf, type UdcError } from "@jsudc/core";

/** @experimental */
export type EditorKind = "text" | "number" | "checkbox" | "date" | "datetime" | "select" | "lookup";

/** What an editor commits: the input's text or checkbox state, or a picked lookup key (list). */
export type EditorRaw = string | boolean | { picked: unknown };

/** Which editor a field gets. @experimental */
export function editorKind(def: FieldDef | undefined): EditorKind {
  if (lookupOf(def)) return "lookup";
  switch (def?.type) {
    case "integer":
    case "decimal":
    case "year":
    case "rating":
      return "number";
    case "bool":
      return "checkbox";
    case "date":
      return "date";
    case "datetime":
      return "datetime";
    case "enum":
      return "select";
    default:
      return "text";
  }
}

/** What the editor's input shows for a stored value. @experimental */
export function toEditorValue(v: unknown, kind: EditorKind): string | boolean {
  if (kind === "checkbox") return v === true;
  if (v === null || v === undefined) return "";
  if (kind === "datetime" && typeof v === "string") return v.slice(0, 16);
  return String(v);
}

/**
 * The stored value for the editor's input, or `{error}` when the input
 * cannot be one (the server validates the rest: range, required, length). @experimental
 */
export function fromEditorValue(
  raw: EditorRaw,
  kind: EditorKind,
  def: FieldDef | undefined,
): { value: unknown } | { error: string } {
  if (typeof raw === "object") return { value: raw.picked };
  if (kind === "checkbox") return { value: raw === true };
  const s = String(raw);
  if (s.trim() === "") return { value: null };
  if (kind === "number") {
    const n = Number(s);
    if (!Number.isFinite(n)) return { error: "must be a number" };
    if ((def?.type === "integer" || def?.type === "year") && !Number.isInteger(n)) {
      return { error: "must be a whole number" };
    }
    return { value: n };
  }
  if (kind === "datetime") return { value: new Date(s).toISOString() };
  return { value: s };
}

/** Whether an edit changed nothing (`undefined`, `""` and `null` are one). @experimental */
export function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (v === undefined || v === "" ? null : v);
  if (Array.isArray(a) || Array.isArray(b))
    return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return norm(a) === norm(b);
}

/** The message a `validation_error` carries for one field, else its overall message. @experimental */
export function fieldProblem(err: UdcError, field: string): string {
  const problems = err.details?.problems;
  if (Array.isArray(problems)) {
    const hit = problems.find(
      (p): p is { field: string; message: string } =>
        !!p && typeof p === "object" && (p as { field?: unknown }).field === field,
    );
    if (hit) return hit.message;
  }
  return err.message;
}
