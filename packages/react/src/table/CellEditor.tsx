import { type FieldDef, lookupOf } from "@jsudc/core";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils.js";
import { LookupCombobox } from "../lookup/LookupCombobox.js";
import { useTimezone } from "../time/timezone.js";
import { useUiKit } from "../ui-kit/context.js";

export type CommitReason = "enter" | "tab" | "shift-tab" | "blur";

export {
  type EditorKind,
  type EditorRaw,
  editorKind,
  fromEditorValue,
  sameValue,
  toEditorValue,
} from "./editing.js";

import { type EditorRaw, editorKind, toEditorValue } from "./editing.js";

/**
 * The input that replaces a cell while it is edited. Enter / blur commit,
 * Tab / Shift+Tab commit and move, Escape cancels.
 */
export function CellEditor({
  def,
  initial,
  saving,
  error,
  errorSeq = 0,
  align,
  timeZone,
  onCommit,
  onCancel,
}: {
  def: FieldDef | undefined;
  initial: unknown;
  saving: boolean;
  error: string | null;
  /** Bumped on every failed save, so the same message twice still re-arms the editor. */
  errorSeq?: number;
  align?: "left" | "right" | "center" | undefined;
  /**
   * The zone a `datetime` is edited in: the input shows the instant's wall time there, and what
   * is typed is read there (pass the same zone to `fromEditorValue`). Default the display zone.
   */
  timeZone?: string | undefined;
  onCommit: (raw: EditorRaw, reason: CommitReason) => void;
  onCancel: () => void;
}) {
  const { Spinner } = useUiKit();
  const displayZone = useTimezone().timeZone;
  const zone = timeZone ?? displayZone;
  const kind = editorKind(def);
  const lookup = lookupOf(def);
  const [raw, setRaw] = useState<string | boolean>(() =>
    kind === "lookup" ? "" : toEditorValue(initial, kind, zone),
  );
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (el instanceof HTMLInputElement && (kind === "text" || kind === "number")) el.select();
  }, [kind]);

  // A failed save re-arms the editor so the next Enter / blur commits again.
  useEffect(() => {
    if (error && errorSeq >= 0) done.current = false;
  }, [error, errorSeq]);

  const commit = (reason: CommitReason, value: string | boolean = raw) => {
    if (done.current || saving) return;
    done.current = true;
    onCommit(value, reason);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit("enter");
    } else if (e.key === "Escape") {
      e.preventDefault();
      done.current = true;
      onCancel();
    } else if (e.key === "Tab") {
      e.preventDefault();
      commit(e.shiftKey ? "shift-tab" : "tab");
    }
  };

  const shell = cn(
    "udc:absolute udc:inset-0 udc:z-20 udc:flex udc:items-center udc:bg-surface udc:px-1.5",
    "udc:ring-2 udc:ring-inset",
    error ? "udc:ring-sem-danger" : "udc:ring-ring",
  );
  const field = cn(
    "udc:h-full udc:w-full udc:min-w-0 udc:bg-transparent udc:text-[13px] udc:text-foreground udc:outline-none",
    align === "right" && "udc:text-right udc:tabular-nums",
    align === "center" && "udc:text-center",
  );

  return (
    <div className={shell} data-testid="cell-editor" data-cell-editor="">
      {kind === "lookup" && def && lookup ? (
        <LookupCombobox
          def={def}
          lookup={lookup}
          initial={initial}
          saving={saving}
          onCommit={(picked, reason) => onCommit({ picked }, reason)}
          onCancel={onCancel}
        />
      ) : kind === "checkbox" ? (
        <label className="udc:flex udc:h-full udc:w-full udc:cursor-pointer udc:items-center udc:justify-center">
          <input
            ref={ref}
            type="checkbox"
            className="udc:size-4 udc:accent-[var(--primary)]"
            checked={raw === true}
            disabled={saving}
            onChange={(e) => setRaw(e.target.checked)}
            onKeyDown={onKeyDown}
            onBlur={() => commit("blur")}
          />
        </label>
      ) : kind === "select" ? (
        <select
          ref={ref}
          className={cn(field, "udc:bg-surface")}
          value={String(raw)}
          disabled={saving}
          onChange={(e) => setRaw(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => commit("blur")}
        >
          <option value="">—</option>
          {(def?.values ?? []).map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      ) : (
        <input
          ref={ref}
          type={
            kind === "number"
              ? "number"
              : kind === "date"
                ? "date"
                : kind === "datetime"
                  ? "datetime-local"
                  : "text"
          }
          className={cn(field, "udc:[&::-webkit-inner-spin-button]:hidden")}
          value={String(raw)}
          readOnly={saving}
          maxLength={kind === "text" ? def?.length : undefined}
          min={def?.min}
          max={def?.max}
          onChange={(e) => {
            if (error) done.current = false;
            setRaw(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => commit("blur")}
        />
      )}
      {saving ? <Spinner className="udc:ml-1 udc:shrink-0 udc:text-muted-foreground" /> : null}
      {error ? (
        <div
          role="alert"
          data-testid="cell-error"
          className="udc:absolute udc:top-full udc:left-0 udc:z-30 udc:mt-1 udc:w-max udc:max-w-72 udc:rounded-md udc:border udc:border-sem-danger/40 udc:bg-sem-danger-bg udc:px-2 udc:py-1 udc:text-xs udc:font-medium udc:text-sem-danger udc:shadow-md"
        >
          {error}
        </div>
      ) : null}
    </div>
  );
}
