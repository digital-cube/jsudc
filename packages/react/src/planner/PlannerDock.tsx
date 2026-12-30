// The planner's dock (`planner.dock`, R1): a horizontal handle under the grid and, under it, the
// host's content. Both are siblings of the planner's layout (the grid, the unplaced column), not
// in the scroll frame: the dock does not scroll with the rows, and the grid's keyboard (its one
// tab stop, its arrows) hears nothing of what happens in it.
//
// Three ways to stand, by the planner's own box:
//   split    it has a height to share: the grid and the dock share it, the handle moves the line
//   content  it has none (its height is its content's): the dock at its content's, no handle
//   narrow   the narrow layout: the grid and the dock at their full heights, no handle
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import {
  type DockMove,
  dockDefaultSize,
  dockDrawnShare,
  dockKeyMove,
  dockLimits,
  dockShare,
  usePlannerDockState,
} from "./dock.js";
import type { PlannerDockOptions } from "./host.js";

/** How far (px) the pointer moves before a press on the handle becomes a drag. */
const DRAG_THRESHOLD = 3;

interface DockBox {
  /** The height the grid and the dock share (px, without the handle); 0: not laid out yet. */
  room: number;
  /** The planner's box has a height of its own to share. */
  bounded: boolean;
}

/**
 * What the dock and the layout above it measure. Their two heights together do not depend on
 * where the line between them is, so a resize of the dock changes nothing here.
 *
 * `bounded` is read off a probe in the dock, `height: 100%`: a percentage resolves only where
 * the chain of boxes above has a height that is not its content's. Not laid out (a hidden tab):
 * what it was.
 */
function useDockBox(
  layoutRef: RefObject<HTMLElement | null>,
  dockRef: RefObject<HTMLElement | null>,
  probeRef: RefObject<HTMLElement | null>,
): DockBox {
  const [box, setBox] = useState<DockBox>({ room: 0, bounded: true });
  useLayoutEffect(() => {
    const layout = layoutRef.current;
    const dock = dockRef.current;
    const probe = probeRef.current;
    if (!layout || !dock || !probe) return;
    const height = (el: HTMLElement) => el.getBoundingClientRect().height;
    const measure = () => {
      const room = height(layout) + height(dock);
      if (!(room > 0)) return;
      const bounded = height(probe) > 0;
      setBox((b) =>
        b.bounded === bounded && Math.abs(b.room - room) < 0.5 ? b : { room, bounded },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    for (const el of [layout, dock, probe]) watch.observe(el);
    return () => watch.disconnect();
  }, [layoutRef, dockRef, probeRef]);
  return box;
}

/** A drag of the handle, from its press. */
interface HandleDrag {
  pointerId: number;
  y: number;
  /** The dock's height (px) and its (last open) size at the press. */
  px: number;
  size: number;
  moved: boolean;
  /**
   * The dock follows the pointer. Not at once when the press was on a folded dock: it opens at
   * its last size, and is followed from where the pointer reaches it.
   */
  follows: boolean;
  /** What was last asked for. */
  askedSize: number;
  askedFolded: boolean;
}

export function PlannerDock({
  collection,
  dock,
  narrow,
  layoutRef,
}: {
  collection: string;
  dock: PlannerDockOptions;
  narrow: boolean;
  /** The planner's layout (the grid, the unplaced column): what the dock shares its height with. */
  layoutRef: RefObject<HTMLElement | null>;
}) {
  const { t } = useI18n();
  const id = useId();
  const dockRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const state = usePlannerDockState(collection, dock);
  const box = useDockBox(layoutRef, dockRef, probeRef);
  const mode = narrow ? "narrow" : box.bounded ? "split" : "content";
  const split = mode === "split";
  const limits = dockLimits(dock, box.room);
  // Without a handle nothing here could open it again: it is drawn open.
  const folded = split && (state.folded || limits.tight);
  const shown = folded ? 0 : dockDrawnShare(state.size, limits);

  const drag = useRef<HandleDrag | null>(null);
  const [dragging, setDragging] = useState(false);

  const apply = (move: DockMove) => {
    if (move.size !== undefined && move.size !== state.size) state.setSize(move.size);
    if (move.folded !== undefined && move.folded !== state.folded) state.setFolded(move.folded);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || limits.tight || limits.room === 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = {
      pointerId: e.pointerId,
      y: e.clientY,
      px: folded
        ? (dockRef.current?.getBoundingClientRect().height ?? 0)
        : dockDrawnShare(state.size, limits) * limits.room,
      size: state.size,
      moved: false,
      follows: !folded,
      askedSize: state.size,
      askedFolded: state.folded,
    };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const up = d.y - e.clientY;
    if (!d.moved) {
      if (Math.abs(up) < DRAG_THRESHOLD) return;
      d.moved = true;
      setDragging(true);
    }
    const ask = (size: number, fold: boolean) => {
      if (size !== d.askedSize) {
        d.askedSize = size;
        state.setSize(size);
      }
      if (fold !== d.askedFolded) {
        d.askedFolded = fold;
        state.setFolded(fold);
      }
    };
    const at = d.px + up;
    // Folded by the drag: the size it goes back to is the one the drag began from, not the
    // smallest the pointer passed on its way down.
    if (at < limits.minPx) {
      ask(d.size, true);
      return;
    }
    if (!d.follows) {
      if (at < dockDrawnShare(d.size, limits) * limits.room) {
        ask(d.size, false);
        return;
      }
      d.follows = true;
    }
    ask(dockShare(Math.min(at, limits.maxPx) / limits.room), false);
  };
  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const move = dockKeyMove(e.key, { size: state.size, folded }, limits);
    if (!move) return;
    e.preventDefault();
    apply(move);
  };

  const percent = (v: number) => Math.round(v * 100);
  const style: CSSProperties | undefined = !split
    ? undefined
    : folded
      ? { flex: "0 1 auto", maxHeight: limits.minPx }
      : // Before the first measure (a server render): the share of the planner's whole box.
        { flex: `0 1 ${limits.room > 0 ? `${shown * limits.room}px` : `${shown * 100}%`}` };

  return (
    <>
      {split ? (
        // biome-ignore lint/a11y/useSemanticElements: a splitter: an <hr> takes no focus nor keys
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={t("APP", "PLANNER_DOCK_RESIZE")}
          aria-controls={id}
          aria-valuenow={percent(shown)}
          aria-valuemin={0}
          aria-valuemax={limits.tight ? 0 : percent(limits.max)}
          tabIndex={0}
          className="udc-planner-dock-handle"
          data-testid="planner-dock-handle"
          data-dragging={dragging || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onDoubleClick={() => {
            if (!limits.tight) apply({ size: dockDefaultSize(dock), folded: false });
          }}
          onKeyDown={onKeyDown}
        >
          <span aria-hidden className="udc-planner-dock-grip" />
        </div>
      ) : null}
      <div
        ref={dockRef}
        id={id}
        className="udc-planner-dock"
        data-testid="planner-dock"
        data-mode={mode}
        data-folded={folded || undefined}
        style={style}
      >
        <div ref={probeRef} aria-hidden className="udc-planner-dock-probe" />
        <div className="udc-planner-dock-content">{dock.render({ folded, narrow })}</div>
      </div>
    </>
  );
}
