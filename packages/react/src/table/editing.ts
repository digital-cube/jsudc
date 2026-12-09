// Cell editing without its input (React Native 2/19): which editor a field gets,
// what it shows for a stored value, the value it commits, and the message a validation error
// carries for one field. The web's `CellEditor` and the calendar's detail draw on these.
import { type FieldDef, lookupOf, type UdcError } from "@jsudc/core";
import { browserZone, zonedParts, zonedToInstant } from "../time/zoned.js";

export type EditorKind = "text" | "number" | "checkbox" | "date" | "datetime" | "select" | "lookup";

/** What an editor commits: the input's text or checkbox state, or a picked lookup key (list). */
export type EditorRaw = string | boolean | { picked: unknown };

/** Which editor a field gets. */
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

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/**
 * A stored instant as a `datetime-local` input's text (`2027-03-28T01:30`): its wall time in
 * `timeZone`. A text no `Date` reads is shown as it is, cut to the input's 16 characters.
 */
export function wallInputValue(v: string, timeZone: string): string {
  const at = Date.parse(v);
  if (Number.isNaN(at)) return v.slice(0, 16);
  const p = zonedParts(at, timeZone);
  return `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}T${pad(p.hh)}:${pad(p.mm)}`;
}

/**
 * A `datetime-local` input's text (`2027-03-28T02:30`, seconds optional) read as a wall time in
 * `timeZone`, as the instant's ISO string in UTC; `null` when it is not one. A wall time the
 * clocks skip lands past the gap, one they repeat is the first of the two (`zonedToInstant`).
 */
export function wallInputIso(s: string, timeZone: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s.trim());
  if (!m) return null;
  const [y = 0, mo = 0, d = 0, hh = 0, mm = 0, ss = 0] = m.slice(1).map((x) => Number(x ?? 0));
  const at = zonedToInstant({ y, m: mo, d, hh, mm, ss }, timeZone);
  return Number.isNaN(at) ? null : new Date(at).toISOString();
}

/**
 * What the editor's input shows for a stored value. A `datetime` shows its wall time in
 * `timeZone`, the display zone (`useTimezone().timeZone`; default the browser's).
 */
export function toEditorValue(
  v: unknown,
  kind: EditorKind,
  timeZone: string = browserZone(),
): string | boolean {
  if (kind === "checkbox") return v === true;
  if (v === null || v === undefined) return "";
  if (kind === "datetime" && typeof v === "string") return wallInputValue(v, timeZone);
  return String(v);
}

/**
 * The stored value for the editor's input, or `{error}` when the input
 * cannot be one (the server validates the rest: range, required, length).
 * A `datetime`'s text is a wall time in `timeZone`, the display zone (default the browser's).
 */
export function fromEditorValue(
  raw: EditorRaw,
  kind: EditorKind,
  def: FieldDef | undefined,
  timeZone: string = browserZone(),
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
  if (kind === "datetime") {
    const iso = wallInputIso(s, timeZone);
    return iso === null ? { error: "must be a date and time" } : { value: iso };
  }
  return { value: s };
}

/** Whether an edit changed nothing (`undefined`, `""` and `null` are one). */
export function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (v === undefined || v === "" ? null : v);
  if (Array.isArray(a) || Array.isArray(b))
    return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return norm(a) === norm(b);
}

/** The message a `validation_error` carries for one field, else its overall message. */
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
