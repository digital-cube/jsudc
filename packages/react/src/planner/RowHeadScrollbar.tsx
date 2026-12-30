// The scrollbar of the row heads' own scroll (`ScrollFrame rowHeadScroll`, R9): under the heads,
// over the frame's visible part, and beside its scroll container, not in it — a `group` is no
// part of an ARIA grid. Drawn, not a native one: those are not there on a Mac or a phone until
// something scrolls, and take their size and colour from the system.
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { makeT, useI18nOptional } from "../i18n/i18n.js";
import { useFrameBox } from "./frameBox.js";
import { ROW_HEAD_SCROLL_STEP, type RowHeadScroll } from "./rowHeadScroll.js";

/** Without a provider: a host's own frame on a page of its own. */
const EN = makeT("en");
/** The thumb's least width, px. */
const THUMB_MIN = 24;

export function RowHeadScrollbar({
  scroll,
  frame,
}: {
  scroll: RowHeadScroll;
  frame: () => HTMLElement | null;
}) {
  const { max } = useSyncExternalStore(scroll.subscribe, scroll.get, scroll.get);
  const el = max > 0 ? frame() : null;
  // All of it fits: no scrollbar, no tab stop.
  return el ? <Bar scroll={scroll} frame={el} /> : null;
}

function Bar({ scroll, frame }: { scroll: RowHeadScroll; frame: HTMLElement }) {
  const t = useI18nOptional()?.t ?? EN;
  const { left, max, width } = useSyncExternalStore(scroll.subscribe, scroll.get, scroll.get);
  const box = useFrameBox(frame);
  const ref = useRef<HTMLDivElement>(null);
  const thumb = Math.min(width, Math.max(THUMB_MIN, (width * width) / (width + max)));
  /** What the thumb travels. */
  const room = Math.max(1, width - thumb);
  const at = max > 0 ? (left / max) * room : 0;

  const drag = useRef<{ id: number; x: number; left: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || drag.current) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    // Beside the thumb: its middle comes to the pointer, and the drag goes on from there.
    if (x < at || x > at + thumb) scroll.moveTo(((x - thumb / 2) / room) * max);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, left: scroll.left };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    scroll.moveTo(d.left + ((e.clientX - d.x) / room) * max);
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const to =
      e.key === "ArrowLeft"
        ? left - ROW_HEAD_SCROLL_STEP
        : e.key === "ArrowRight"
          ? left + ROW_HEAD_SCROLL_STEP
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? max
              : null;
    if (to === null) return;
    e.preventDefault();
    scroll.moveTo(to);
  };

  // Not React's `onWheel`, which cannot keep the page from scrolling as well.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => scroll.wheel(e, true);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scroll]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a scroll region, not a form's <fieldset>
    <div
      ref={ref}
      role="group"
      aria-label={t("APP", "ROW_HEADS_SCROLL")}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll region is reached by Tab
      tabIndex={0}
      data-testid="scroll-frame-row-head-scrollbar"
      className="udc-scroll-frame-row-head-scrollbar"
      style={
        {
          position: "absolute",
          left: box?.left ?? 0,
          top: (box?.top ?? 0) + (box?.height ?? 0),
          width,
          translate: "0 -100%",
          touchAction: "none",
        } as CSSProperties
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onKeyDown={onKeyDown}
    >
      <div
        data-testid="scroll-frame-row-head-thumb"
        className="udc-scroll-frame-row-head-thumb"
        style={{ width: thumb, transform: `translateX(${at}px)` }}
      />
    </div>
  );
}
