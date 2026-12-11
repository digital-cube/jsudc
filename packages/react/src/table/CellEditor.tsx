import { type FieldDef, lookupOf } from "@jsudc/core";
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from "react";
import { joinWall, parseIsoDay, splitWall } from "../datepicker/model.js";
import { useI18nOptional } from "../i18n/i18n.js";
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
 * Tab / Shift+Tab commit and move, Escape cancels. A `date` opens the kit's
 * `DatePicker` with its calendar out (a pick commits); a `datetime` is that
 * picker and a time field, with Tab between the two.
 */
export function CellEditor({
  def,
  initial,
  saving,
  error,
  errorSeq = 0,
  align,
  timeZone,
  dateFormat,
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
  /**
   * The pattern a `date` / `datetime`'s day is shown in, in the `date_format` transform's tokens
   * (`DD.MM.YYYY`); the table passes its column's. Default the locale's medium date.
   */
  dateFormat?: string | undefined;
  onCommit: (raw: EditorRaw, reason: CommitReason) => void;
  onCancel: () => void;
}) {
  const { Spinner, DatePicker } = useUiKit();
  const i18n = useI18nOptional();
  const displayZone = useTimezone().timeZone;
  const zone = timeZone ?? displayZone;
  const kind = editorKind(def);
  const lookup = lookupOf(def);
  const [raw, setRaw] = useState<string | boolean>(() =>
    kind === "lookup" ? "" : toEditorValue(initial, kind, zone),
  );
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A date editor is a trigger and a calendar in a portal: focus moving between them is not a
  // blur of the editor; leaving both is (checked once the focus has landed).
  const composite = kind === "date" || kind === "datetime";
  // Whether the focus is in the editor or its calendar (React's focus events cross the portal).
  const focusIn = useRef(false);
  useEffect(() => () => clearTimeout(blurTimer.current), []);

  useEffect(() => {
    const el = ref.current;
    // A datetime's picker takes the focus itself (its `autoFocus`), not the time field.
    if (!el || kind === "datetime") return;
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

  const cancelled = useRef(false);
  /** Escape: once, even when both listeners below see the key. */
  const cancel = () => {
    if (cancelled.current) return;
    cancelled.current = true;
    done.current = true;
    onCancel();
  };
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;

  // Esc in a date's calendar cancels the edit at once. The kit's popover may close on Esc from a
  // document listener, which unmounts the focused day before React's own keydown would bubble up
  // to this editor; a listener on the window, in the capture phase, runs before it.
  useEffect(() => {
    if (kind !== "date") return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && focusIn.current) cancelRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [kind]);

  const onKeyDown = (e: KeyboardEvent) => {
    const inCell = shellRef.current?.contains(e.target as Node) ?? false;
    if (kind === "datetime" && e.key === "Tab" && inCell) {
      // Tab from the day to the time and Shift+Tab back stay in the editor.
      const onTime = e.target === ref.current;
      if (e.shiftKey === onTime) return;
    }
    // Esc in a datetime's calendar closes the calendar only; the next one cancels.
    if (kind === "datetime" && e.key === "Escape" && !inCell) return;
    if (e.key === "Enter") {
      e.preventDefault();
      commit("enter");
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Tab") {
      e.preventDefault();
      commit(e.shiftKey ? "shift-tab" : "tab");
    }
  };

  const shell = cn(
    "udc:absolute udc:inset-0 udc:z-20 udc:flex udc:items-center udc:bg-surface udc:px-1.5",
    // A date editor is a button with an icon and a clear control (and a time field): in a
    // narrow column it is wider than the cell, over the next one, while it is open.
    kind === "date" && "udc:min-w-44",
    kind === "datetime" && "udc:min-w-72",
    "udc:ring-2 udc:ring-inset",
    error ? "udc:ring-sem-danger" : "udc:ring-ring",
  );
  const field = cn(
    "udc:h-full udc:w-full udc:min-w-0 udc:bg-transparent udc:text-[13px] udc:text-foreground udc:outline-none",
    align === "right" && "udc:text-right udc:tabular-nums",
    align === "center" && "udc:text-center",
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the focus of the date editors' parts, not an interaction of its own.
    <div
      ref={shellRef}
      className={shell}
      data-testid="cell-editor"
      data-cell-editor=""
      onKeyDown={composite ? onKeyDown : undefined}
      onFocus={
        composite
          ? () => {
              clearTimeout(blurTimer.current);
              focusIn.current = true;
            }
          : undefined
      }
      onBlur={
        composite
          ? () => {
              clearTimeout(blurTimer.current);
              blurTimer.current = setTimeout(() => {
                focusIn.current = false;
                commit("blur");
              }, 0);
            }
          : undefined
      }
    >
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
      ) : kind === "date" ? (
        <DatePicker
          value={parseIsoDay(String(raw).slice(0, 10)) ? String(raw).slice(0, 10) : null}
          onChange={(iso) => {
            if (error) done.current = false;
            setRaw(iso ?? "");
            commit("enter", iso ?? "");
          }}
          defaultOpen
          format={dateFormat}
          clearable={!def?.required}
          disabled={saving}
          data-testid="cell-date"
          className="udc:h-7 udc:w-full"
        />
      ) : kind === "datetime" ? (
        <DateTimeFields
          raw={String(raw)}
          saving={saving}
          required={!!def?.required}
          timeRef={ref}
          format={dateFormat}
          timeLabel={i18n?.t("APP", "DATE_TIME") ?? "Time"}
          onChange={(next) => {
            if (error) done.current = false;
            setRaw(next);
          }}
        />
      ) : (
        <input
          ref={ref}
          type={kind === "number" ? "number" : "text"}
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

/**
 * A datetime's two fields: the kit's `DatePicker` for the day and a plain time field, both
 * edited as the wall time in the editor's zone (`2027-03-28T01:30`, what `fromEditorValue` reads).
 */
function DateTimeFields({
  raw,
  saving,
  required,
  timeRef,
  format,
  timeLabel,
  onChange,
}: {
  raw: string;
  format: string | undefined;
  saving: boolean;
  required: boolean;
  timeRef: RefObject<HTMLInputElement | null>;
  timeLabel: string;
  onChange: (raw: string) => void;
}) {
  const { DatePicker } = useUiKit();
  const { date, time } = splitWall(raw);
  return (
    <div className="udc:flex udc:h-full udc:w-full udc:min-w-0 udc:items-center udc:gap-1">
      <div className="udc:min-w-0 udc:flex-1">
        <DatePicker
          autoFocus
          format={format}
          value={parseIsoDay(date) ? date : null}
          onChange={(iso) => onChange(joinWall(iso ?? "", iso ? time : ""))}
          clearable={!required}
          disabled={saving}
          data-testid="cell-date"
          className="udc:h-7 udc:w-full"
        />
      </div>
      <input
        ref={timeRef}
        type="time"
        aria-label={timeLabel}
        data-testid="cell-time"
        className="udc:h-7 udc:w-[6.5rem] udc:shrink-0 udc:rounded-md udc:border udc:border-border-strong/80 udc:bg-surface udc:px-1.5 udc:text-[13px] udc:tabular-nums udc:text-foreground udc:outline-none udc:focus-visible:border-ring udc:focus-visible:ring-2 udc:focus-visible:ring-ring/30"
        value={time}
        readOnly={saving}
        onChange={(e) => onChange(joinWall(date, e.target.value))}
      />
    </div>
  );
}
