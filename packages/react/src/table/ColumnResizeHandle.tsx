// The handle on the right edge of a resizable column's header (TCK6Y3UJTW): a drag with the
// pointer (captured, so the column follows it outside the header too), the arrow keys on the
// focused handle, a double click or Enter to drop the dragged width. The width it reports is
// already clamped to the column's bounds; the table keeps it.
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "../lib/utils.js";
import { clampColumnWidth } from "./columnResize.js";

export interface ColumnResizeHandleProps {
  /** Becomes `data-testid="col-resize-<field>"`. */
  field: string;
  /** The handle's accessible name ("Resize column Description"). */
  label: string;
  /** The column's width now, in px. */
  width: number;
  /**
   * The column's width as drawn, read when a drag or a key press starts (J5: a content-sized
   * column has no width of its own until the first drag). Absent: `width`.
   */
  measure?: (() => number) | undefined;
  min: number;
  /** `Infinity`: no ceiling. */
  max: number;
  /** Pixels per Left / Right key press. */
  step: number;
  /** Double click and Enter drop the manual width. */
  resettable: boolean;
  /** The width while a drag is under way (`null`: the drag ended or was called off). */
  onDraft: (width: number | null) => void;
  /** A new width the person settled on. */
  onCommit: (width: number) => void;
  /** Drop the manual width: the view lays the column out again. */
  onReset: () => void;
  /**
   * The table draws column dividers (J3): the handle's line shows at rest as the divider,
   * 1 px × 16 px in `--udc-table-divider-color`, and turns into today's full-height
   * `--primary` line on hover, focus and while dragging.
   */
  divider?: boolean | undefined;
}

interface Drag {
  pointerId: number;
  startX: number;
  startWidth: number;
  width: number;
  stop: (commit: boolean) => void;
}

export function ColumnResizeHandle(props: ColumnResizeHandleProps) {
  const { width, min, max } = props;
  const [dragging, setDragging] = useState(false);
  const drag = useRef<Drag | null>(null);
  // The latest callbacks, for the listeners a drag puts on the window.
  const cb = useRef(props);
  cb.current = props;
  // A drag still running when the header unmounts (the column was removed) is called off.
  useEffect(() => () => drag.current?.stop(false), []);

  const bounds = { min, max };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return;
    // No text selection, no focus ring on a press, no sort.
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer (a test) cannot be captured; the window listeners still follow it.
    }
    const doc = el.ownerDocument;
    const win = doc.defaultView ?? window;
    const start = props.measure?.() ?? width;
    const body = doc.body.style;
    const before = { cursor: body.cursor, userSelect: body.userSelect };
    body.cursor = "col-resize";
    body.userSelect = "none";

    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId) return;
      const next = clampColumnWidth(d.startWidth + ev.clientX - d.startX, bounds);
      if (next === d.width) return;
      d.width = next;
      cb.current.onDraft(next);
    };
    const up = (ev: PointerEvent) => {
      if (drag.current && ev.pointerId === drag.current.pointerId) drag.current.stop(true);
    };
    const cancel = (ev: PointerEvent) => {
      if (drag.current && ev.pointerId === drag.current.pointerId) drag.current.stop(false);
    };
    const key = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      // The width goes back; nothing else (a dialog, the row menu) hears this Escape.
      ev.preventDefault();
      ev.stopPropagation();
      drag.current?.stop(false);
    };
    const stop = (commit: boolean) => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      win.removeEventListener("pointermove", move);
      win.removeEventListener("pointerup", up);
      win.removeEventListener("pointercancel", cancel);
      win.removeEventListener("keydown", key, true);
      body.cursor = before.cursor;
      body.userSelect = before.userSelect;
      try {
        if (el.hasPointerCapture?.(d.pointerId)) el.releasePointerCapture(d.pointerId);
      } catch {
        // Already released.
      }
      setDragging(false);
      cb.current.onDraft(null);
      // A press without a move is no resize: the column keeps the width the view gives it.
      if (commit && d.width !== d.startWidth) cb.current.onCommit(d.width);
    };
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startWidth: start,
      width: start,
      stop,
    };
    win.addEventListener("pointermove", move);
    win.addEventListener("pointerup", up);
    win.addEventListener("pointercancel", cancel);
    win.addEventListener("keydown", key, true);
    setDragging(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    const now =
      e.key === "ArrowLeft" || e.key === "ArrowRight" ? (props.measure?.() ?? width) : width;
    if (e.key === "ArrowLeft") next = now - props.step;
    else if (e.key === "ArrowRight") next = now + props.step;
    else if (e.key === "Home") next = min;
    else if (e.key === "End" && Number.isFinite(max)) next = max;
    else if (e.key === "Enter" && props.resettable) {
      e.preventDefault();
      e.stopPropagation();
      props.onReset();
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    const w = clampColumnWidth(next, bounds);
    if (w !== now) props.onCommit(w);
  };

  const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (props.resettable) props.onReset();
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable separator is the ARIA window splitter; <hr> takes no focus
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={props.label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={Number.isFinite(max) ? max : undefined}
      tabIndex={0}
      data-testid={`col-resize-${props.field}`}
      data-dragging={dragging || undefined}
      data-divider={props.divider || undefined}
      onPointerDown={onPointerDown}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      className={cn(
        "udc-col-resize udc:group/resize udc:absolute udc:inset-y-0 udc:right-0 udc:z-[2] udc:w-2 udc:cursor-col-resize udc:touch-none udc:select-none udc:outline-none",
        props.divider
          ? // The divider at rest (1 px × 16 px, centred); on hover, focus and while dragging
            // the primary line, full height.
            cn(
              "udc:after:pointer-events-none udc:after:absolute udc:after:top-1/2 udc:after:right-0 udc:after:h-4 udc:after:w-px udc:after:-translate-y-1/2 udc:after:rounded-full udc:after:transition-[height,background-color,opacity]",
              "udc:after:bg-[color:var(--udc-table-divider-color,var(--input))]",
              "udc:hover:after:h-full udc:hover:after:w-0.5 udc:hover:after:bg-primary udc:hover:after:opacity-60",
              "udc:focus-visible:after:h-full udc:focus-visible:after:w-0.5 udc:focus-visible:after:bg-primary udc:focus-visible:after:opacity-100",
              "udc:data-[dragging]:after:h-full udc:data-[dragging]:after:w-0.5 udc:data-[dragging]:after:bg-primary udc:data-[dragging]:after:opacity-100",
            )
          : cn(
              // The line: on the column's right edge, shown on hover, focus and while dragging.
              "udc:after:pointer-events-none udc:after:absolute udc:after:inset-y-1 udc:after:right-0 udc:after:w-0.5 udc:after:rounded-full udc:after:bg-primary udc:after:opacity-0 udc:after:transition-opacity",
              "udc:hover:after:opacity-60 udc:focus-visible:after:opacity-100 udc:data-[dragging]:after:opacity-100 udc:data-[dragging]:after:inset-y-0",
              "udc:focus-visible:after:inset-y-0",
            ),
      )}
    />
  );
}

/**
 * The divider of a column that has no resize handle (J3): the same resting line, 1 px × 16 px
 * at the header cell's right edge, without the handle.
 */
export function ColumnDivider({ field }: { field: string }) {
  return (
    <span
      aria-hidden
      data-testid={`col-divider-${field}`}
      className={cn(
        "udc-col-divider udc:pointer-events-none udc:absolute udc:top-1/2 udc:right-0 udc:h-4 udc:w-px udc:-translate-y-1/2 udc:rounded-full",
        "udc:bg-[color:var(--udc-table-divider-color,var(--input))]",
      )}
    />
  );
}
