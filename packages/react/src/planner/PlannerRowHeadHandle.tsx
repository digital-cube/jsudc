// The handle on the line between the row heads and the days (`planner.rowHeadResize`, R8). It
// stands over the grid, beside its scroll container and not in it: a separator is no part of an
// ARIA grid, and the grid's keyboard (its one tab stop, its arrows) hears nothing of it. What a
// wheel does over it is the grid's, though, so it is passed on.
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import { clampRowHead, type RowHeadHandle, rowHeadKeyWidth } from "./rowHead.js";

/** How far (px) the pointer moves before a press on the handle becomes a drag. */
const DRAG_THRESHOLD = 3;
/** A wheel's line (`deltaMode` 1) in px. */
const WHEEL_LINE = 40;

const NEVER = () => () => {};
const NONE = () => null;

interface Box {
  left: number;
  top: number;
  height: number;
}

/** Where the grid stands in what it shares with the handle, and how much of it is drawn. */
function useFrameBox(frame: HTMLElement): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const content = frame.querySelector<HTMLElement>("[data-scroll-frame-content]");
    const measure = () => {
      const next: Box = {
        left: frame.offsetLeft + frame.clientLeft,
        top: frame.offsetTop + frame.clientTop,
        // The head and the panels; above the sideways scrollbar when they do not fit.
        height: Math.min(frame.clientHeight, content?.offsetHeight ?? frame.clientHeight),
      };
      setBox((b) =>
        b && b.left === next.left && b.top === next.top && b.height === next.height ? b : next,
      );
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const watch = new ResizeObserver(measure);
    watch.observe(frame);
    if (content) watch.observe(content);
    return () => watch.disconnect();
  }, [frame]);
  return box;
}

export function PlannerRowHeadHandle({
  handle,
  inert,
}: {
  handle: RowHeadHandle;
  /** A drag of an item is under way: the pointer reaches what is under the handle. */
  inert: boolean;
}) {
  const { t } = useI18n();
  const { frame, limits, link } = handle;
  const ref = useRef<HTMLDivElement>(null);
  const box = useFrameBox(frame);
  const [draft, setDraft] = useState<number | null>(null);
  // Linked, the width all of them are drawn at, a drag in another one included.
  const shared = useSyncExternalStore(
    link?.subscribe ?? NEVER,
    link?.getRowHead ?? NONE,
    link?.getRowHead ?? NONE,
  );
  const shown = draft ?? shared ?? handle.width;

  const drag = useRef<{ pointerId: number; x: number; from: number; px: number | null } | null>(
    null,
  );
  const latest = useRef(handle);
  latest.current = handle;
  const stop = (px: number | null) => {
    drag.current = null;
    setDraft(null);
    latest.current.end(px);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { pointerId: e.pointerId, x: e.clientX, from: shown, px: null };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const by = e.clientX - d.x;
    if (d.px === null && Math.abs(by) < DRAG_THRESHOLD) return;
    const px = Math.round(clampRowHead(d.from + by, limits));
    if (px === d.px) return;
    d.px = px;
    setDraft(px);
    handle.draw(px);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d?.pointerId !== e.pointerId) return;
    if (d.px === null) drag.current = null;
    else stop(d.px === Math.round(d.from) ? null : d.px);
  };
  /** The pointer is gone (a cancelled touch): as it was. After a release there is no drag. */
  const onPointerLost = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d?.pointerId !== e.pointerId) return;
    if (d.px === null) drag.current = null;
    else stop(null);
  };
  // The handle goes during its drag (the planner got too narrow for it): the drag ends with it.
  useEffect(
    () => () => {
      if (drag.current?.px != null) latest.current.end(null);
      drag.current = null;
    },
    [],
  );

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const px = rowHeadKeyWidth(e.key, shown, limits);
    if (px === null) return;
    e.preventDefault();
    if (!drag.current) handle.ask(px);
  };

  // Not React's `onWheel`, which cannot keep the page from scrolling as well.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const unit = e.deltaMode === 1 ? WHEEL_LINE : e.deltaMode === 2 ? frame.clientHeight : 1;
      const { scrollLeft, scrollTop } = frame;
      frame.scrollLeft += e.deltaX * unit;
      frame.scrollTop += e.deltaY * unit;
      if (frame.scrollLeft !== scrollLeft || frame.scrollTop !== scrollTop) e.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [frame]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a splitter: an <hr> takes no focus nor keys
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      aria-label={t("APP", "PLANNER_ROW_HEAD_RESIZE")}
      aria-valuenow={Math.round(shown)}
      aria-valuemin={Math.round(limits.min)}
      aria-valuemax={Math.round(limits.max)}
      tabIndex={0}
      className="udc-planner-row-head-handle"
      data-testid="planner-row-head-handle"
      data-dragging={draft !== null || undefined}
      style={{
        left: (box?.left ?? 0) + shown,
        top: box?.top ?? 0,
        height: box?.height ?? 0,
        ...(inert ? { pointerEvents: "none" } : {}),
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerLost}
      onLostPointerCapture={onPointerLost}
      onDoubleClick={() => handle.reset()}
      onKeyDown={onKeyDown}
    />
  );
}
