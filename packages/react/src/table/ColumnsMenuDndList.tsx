// The "Table columns" menu's rows with a drag handle each (Q4).
// Needs the `@dnd-kit/core`, `@dnd-kit/sortable` and `@dnd-kit/utilities` peers, so it is a
// subpath of its own (`@jsudc/react/columns-menu-dnd`): the menu, in the main entry, takes it
// from the host's renderer registry.
import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type Modifier,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import type { ColumnsMenuListProps } from "./columnsMenuList.js";
import type { UdcTableColumnItem } from "./columnVisibility.js";

export type { ColumnsMenuListProps } from "./columnsMenuList.js";

/** How long a dropped row waits, where it was dropped, for a host that controls the order. */
const SETTLE_MS = 800;

/** The rows move up and down only. */
const vertical: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/** dnd-kit's own (English) announcements: silent, the list has a live line of its own. */
const SILENT: Announcements = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
};

function SortableRow(props: {
  column: UdcTableColumnItem;
  onStep: (id: string, by: -1 | 1) => void;
  children: ReactNode;
}) {
  const { column, onStep } = props;
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: column.id });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    // Neither the list scrolls nor anything around the menu hears the arrow.
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) onStep(column.id, e.key === "ArrowUp" ? -1 : 1);
  };

  return (
    <li
      ref={setNodeRef}
      data-testid={`columns-menu-row-${column.id}`}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "udc:flex udc:items-center udc:rounded-md udc:[&>label]:min-w-0 udc:[&>label]:flex-1",
        isDragging && "udc:relative udc:z-10 udc:bg-surface-raised udc:shadow-md",
      )}
    >
      {props.children}
      <button
        ref={setActivatorNodeRef}
        type="button"
        data-testid={`columns-menu-handle-${column.id}`}
        aria-label={t("APP", "COLUMNS_MENU_MOVE", { label: column.label })}
        aria-describedby={attributes["aria-describedby"]}
        title={t("APP", "COLUMNS_MENU_MOVE_HINT")}
        className="udc:grid udc:h-7 udc:w-7 udc:shrink-0 udc:cursor-grab udc:touch-none udc:select-none udc:place-items-center udc:rounded-md udc:text-muted-foreground udc:outline-none udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-inset udc:focus-visible:ring-ring udc:active:cursor-grabbing"
        {...listeners}
        onKeyDown={onKeyDown}
      >
        <GripVertical aria-hidden className="udc:size-3.5" />
      </button>
    </li>
  );
}

/**
 * The menu's list while the table's order is the person's (`orderEnabled`): each movable row has
 * a handle that drags it (mouse, pen or touch) or moves it one place with Arrow Up / Down, and an
 * `aria-live` line says the new position. A pinned row has none and is no drop target. Register it
 * on the table's renderer (`RENDERERS` of `@jsudc/react/all` has it):
 *
 *   createRendererRegistry({ ...tableRenderer, columnsMenuList: ColumnsMenuDndList })
 */
export function ColumnsMenuDndList({ state, renderItem }: ColumnsMenuListProps) {
  const { t } = useI18n();
  const { columns, move } = state;
  const current = useMemo(() => columns.filter((c) => c.movable).map((c) => c.id), [columns]);
  const key = JSON.stringify(current);

  // Where a drop left the rows, until the order the hook gives changes: a host that controls it
  // may answer a moment later, and the row must not jump back meanwhile.
  const [dropped, setDropped] = useState<{ ids: string[]; over: string } | null>(null);
  const ids = dropped?.over === key ? dropped.ids : current;
  useEffect(() => {
    if (!dropped) return;
    if (dropped.over !== key) return setDropped(null);
    const timer = setTimeout(() => setDropped(null), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [dropped, key]);

  // The live line follows the order the hook gives, so it never names a place the host refused.
  const [said, setSaid] = useState("");
  const asked = useRef<{ id: string; focus: boolean } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const latest = useRef({ columns, t });
  latest.current = { columns, t };
  const shownKey = useRef(key);
  useEffect(() => {
    if (shownKey.current === key) return;
    shownKey.current = key;
    const moved = asked.current;
    asked.current = null;
    const { columns: now, t: say } = latest.current;
    const at = moved ? now.findIndex((c) => c.id === moved.id) : -1;
    const column = now[at];
    setSaid(
      column
        ? say("APP", "COLUMNS_MENU_MOVED", {
            label: column.label,
            position: at + 1,
            total: now.length,
          })
        : "",
    );
    // A step may take the focused row out of the list's box.
    if (column && moved?.focus) {
      list.current?.children[at]?.scrollIntoView?.({ block: "nearest" });
    }
  }, [key]);

  const moveTo = (id: string, index: number, focus: boolean) => {
    asked.current = { id, focus };
    move(id, index);
  };
  const onStep = (id: string, by: -1 | 1) => {
    const to = current.indexOf(id) + by;
    if (to >= 0 && to < current.length) moveTo(id, to, true);
  };

  const [dragging, setDragging] = useState(false);
  // Escape while dragging puts the row back (dnd-kit's sensor hears it on the document). Marked as
  // handled before that, on the window, so the popover, which closes on Escape, leaves it alone.
  useEffect(() => {
    if (!dragging) return;
    const win = list.current?.ownerDocument.defaultView ?? window;
    const handled = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault();
    };
    win.addEventListener("keydown", handled, true);
    return () => win.removeEventListener("keydown", handled, true);
  }, [dragging]);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(false);
    const id = String(active.id);
    const from = ids.indexOf(id);
    const to = over ? ids.indexOf(String(over.id)) : -1;
    if (from < 0 || to < 0 || from === to) return;
    setDropped({ ids: arrayMove(ids, from, to), over: key });
    moveTo(id, to, false);
  };

  // One sensor for mouse, pen and touch: the handle's `touch-action: none` keeps the browser from
  // scrolling, so a finger needs no long press.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const byId = new Map(columns.map((c) => [c.id, c]));
  const movable = ids.flatMap((id) => byId.get(id) ?? []);
  const pinned = (c: UdcTableColumnItem) => (
    <li key={c.id} data-testid={`columns-menu-row-${c.id}`} data-pin={c.pin ?? undefined}>
      {renderItem(c)}
    </li>
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[vertical]}
      // The list scrolls near its edge, the page behind the menu never.
      autoScroll={{ canScroll: (el) => el === scroller.current }}
      accessibility={{
        announcements: SILENT,
        screenReaderInstructions: { draggable: t("APP", "COLUMNS_MENU_MOVE_HINT") },
      }}
      onDragStart={() => setDragging(true)}
      onDragCancel={() => setDragging(false)}
      onDragEnd={onDragEnd}
    >
      <div
        ref={scroller}
        data-part="columns-menu-list"
        className="udc-scroll-thin udc:-mx-1 udc:max-h-72 udc:overflow-y-auto udc:px-1"
      >
        {/* Clipped, so a row dragged past the last one does not make the list longer. */}
        <ul ref={list} className="udc:overflow-clip">
          {columns.filter((c) => c.pin === "left").map(pinned)}
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {movable.map((c) => (
              <SortableRow key={c.id} column={c} onStep={onStep}>
                {renderItem(c)}
              </SortableRow>
            ))}
          </SortableContext>
          {columns.filter((c) => c.pin === "right").map(pinned)}
        </ul>
      </div>
      <div role="status" aria-live="polite" data-testid="columns-menu-live" className="udc:sr-only">
        {said}
      </div>
    </DndContext>
  );
}
