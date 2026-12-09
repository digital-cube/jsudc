import {
  type CollisionDetection,
  closestCenter,
  closestCorners,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import type { KanbanOptions, LaneFieldType, Row, SchemaDoc } from "@jsudc/core";
import { useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/i18n.js";
import { cn } from "../../lib/utils.js";
import type { LookupBatch } from "../../lookup/batch.js";
import { lookupColor, lookupLabel } from "../../lookup/label.js";
import type { KanbanHost, KanbanLanesProp } from "../host.js";
import { cardShellClass, KanbanCardBody } from "../KanbanCard.js";
import { AddBucketSlot, bucketDndId, type PendingAdd } from "../KanbanColumn.js";
import {
  type Bucket,
  type DropPlan,
  groupCards,
  orderOf,
  type PendingMove,
  priorityTone,
} from "../model.js";
import {
  cellDndId,
  LANES_SURFACE,
  LaneCell,
  LaneColumnHead,
  LaneCorner,
  LaneHead,
} from "./LaneParts.js";
import {
  cellKey,
  copyId,
  groupCells,
  type KanbanLane,
  lanesOf,
  laneValueAfter,
  planCellDrop,
  refusedCells,
} from "./model.js";

/** What a drop in a cell writes besides the order and the bucket: the lane field, and the lanes the host is told. */
export interface LaneMove {
  patch: Record<string, unknown>;
  fromLane: string | null;
  toLane: string | null;
}

export interface LanesBoardProps {
  boardId: string;
  /** The lane field, and its type (checked by the renderer). */
  field: string;
  kind: LaneFieldType;
  opts: KanbanOptions;
  schema: SchemaDoc;
  readOnly: boolean;
  /** The board's cards as listed (one list for the board). */
  cards: readonly Row[];
  buckets: readonly Bucket[];
  pendingMoves: ReadonlyMap<string, PendingMove>;
  pendingAdds: readonly PendingAdd[];
  lanesProp: KanbanLanesProp | undefined;
  /** The board's lookup batch: a lookup lane field's labels. */
  lookups: LookupBatch;
  host: KanbanHost;
  onMove: (plan: DropPlan, move: LaneMove) => void;
  onMoveBucket: (id: string, toIndex: number) => void;
  onQuickAdd: (bucketId: string, title: string, lane: KanbanLane) => void;
  onRename: (bucketId: string, name: string) => void;
  onDelete: (bucketId: string) => void;
  onAddBucket: (name: string) => void;
  onOpen: (row: Row) => void;
}

/** The width of the lane heads' column, and of each bucket's (the design's swimlanes). */
const LANE_HEAD = "8.5rem";
const BUCKET_TRACK = "minmax(14rem, 1fr)";

type Active = { type: "card" | "bucket"; id: string } | null;

const NONE: ReadonlySet<string> = new Set();

const cellOf = (c: {
  id: string | number;
  data: { current?: Record<string, unknown> | undefined };
}) => (typeof c.data.current?.cell === "string" ? c.data.current.cell : null);

/**
 * A dragged column meets only columns. A dragged card meets the card under the pointer, else the
 * cell (or what is nearest: the keyboard has no pointer); in a cell holding cards, the nearest of
 * them. The cells refused to the card (and their cards) are no targets.
 */
const lanesCollision =
  (refused: () => ReadonlySet<string>): CollisionDetection =>
  (args) => {
    if (args.active.data.current?.type === "bucket") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter(
          (c) => c.data.current?.type === "bucket",
        ),
      });
    }
    const out = refused();
    const containers = args.droppableContainers.filter((c) => {
      const cell = cellOf(c);
      return cell !== null && !out.has(cell);
    });
    const scoped = { ...args, droppableContainers: containers };
    const within = pointerWithin(scoped);
    const card = within.find((c) => !String(c.id).startsWith("cell:"));
    if (card) return [card];
    const hits = within.length > 0 ? within : closestCorners(scoped);
    const first = hits[0];
    if (!first || !String(first.id).startsWith("cell:")) return hits;
    const inCell = containers.filter(
      (c) => c.data.current?.sortable?.containerId === String(first.id),
    );
    if (inCell.length === 0) return [first];
    return closestCenter({ ...scoped, droppableContainers: inCell });
  };

/**
 * The lanes board (swimlanes): the buckets across, the lanes down, each card in the cell of its
 * bucket and lane. One CSS grid: the header row and each lane are rows of it (subgrid), so every
 * lane shares the column widths; the header stays on top and the lane heads at the left while the
 * board (the renderer's scroll container) scrolls.
 */
export function LanesBoard(props: LanesBoardProps) {
  const { t } = useI18n();
  const { field, kind, opts, schema, readOnly, buckets, host } = props;
  const lanesOpt = opts.lanes;
  const def = schema.fields[field];

  // --- what is drawn ---------------------------------------------------------------
  const columns = useMemo(
    () => groupCards(props.cards, buckets, opts, props.pendingMoves),
    [props.cards, buckets, opts, props.pendingMoves],
  );
  const shownCards = useMemo(() => Object.values(columns).flat(), [columns]);
  const emptyLabel =
    props.lanesProp?.emptyLabel ?? lanesOpt?.empty_label ?? t("APP", "KANBAN_LANE_EMPTY");
  const hideEmpty = props.lanesProp?.hideEmpty ?? lanesOpt?.hide_empty ?? false;
  const entry = props.lookups.get(field);
  const isPriority = field === opts.card.priority_field;
  const hostLanes = props.lanesProp?.lanes;
  const lanes = useMemo(
    () =>
      lanesOf({
        field,
        kind,
        def,
        cards: shownCards,
        host: hostLanes,
        emptyLabel,
        hideEmpty,
        labelOf: entry ? (k) => lookupLabel(entry.row(k), entry.lookup) : undefined,
        colorOf: entry ? (k) => lookupColor(entry.row(k), entry.lookup) : undefined,
        priorityTone: isPriority ? (v) => priorityTone(v, def) : undefined,
      }),
    [field, kind, def, shownCards, hostLanes, emptyLabel, hideEmpty, entry, isPriority],
  );
  const grid = useMemo(
    () => groupCells(columns, buckets, lanes, field),
    [columns, buckets, lanes, field],
  );

  /** Each drawn copy: its row, bucket and lane. */
  const copies = useMemo(() => {
    const out = new Map<string, { row: Row; bucket: string; lane: string }>();
    for (const bucket of buckets) {
      for (const lane of lanes) {
        for (const row of grid.cells[bucket.id]?.[lane.key] ?? []) {
          out.set(copyId(row.__meta.id, lane.key), { row, bucket: bucket.id, lane: lane.key });
        }
      }
    }
    return out;
  }, [buckets, lanes, grid]);
  const baseIds = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const bucket of buckets) {
      for (const lane of lanes) {
        out[cellKey(bucket.id, lane.key)] = (grid.cells[bucket.id]?.[lane.key] ?? []).map((r) =>
          copyId(r.__meta.id, lane.key),
        );
      }
    }
    return out;
  }, [buckets, lanes, grid]);
  const cellMeta = useMemo(() => {
    const out = new Map<string, { bucket: string; lane: KanbanLane }>();
    for (const bucket of buckets) {
      for (const lane of lanes) out.set(cellKey(bucket.id, lane.key), { bucket: bucket.id, lane });
    }
    return out;
  }, [buckets, lanes]);

  const [dragIds, setDragIds] = useState<Record<string, string[]> | null>(null);
  const [active, setActive] = useState<Active>(null);
  const [overCell, setOverCell] = useState<string | null>(null);
  const ids = dragIds ?? baseIds;

  // --- drag and drop ---------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const [refused, setRefused] = useState<ReadonlySet<string>>(NONE);
  const refusedRef = useRef<ReadonlySet<string>>(NONE);
  const refuse = (next: ReadonlySet<string>) => {
    refusedRef.current = next;
    setRefused(next);
  };
  const collisionDetection = useMemo(() => lanesCollision(() => refusedRef.current), []);

  const containerOf = (dndId: string, from: Record<string, string[]>) =>
    dndId.startsWith("cell:")
      ? dndId.slice(5)
      : (Object.keys(from).find((k) => from[k]?.includes(dndId)) ?? null);

  const reset = () => {
    setActive(null);
    setDragIds(null);
    setOverCell(null);
    if (refusedRef.current.size > 0) refuse(NONE);
  };

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const type = a.data.current?.type === "bucket" ? "bucket" : "card";
    setActive({ type, id: String(a.id) });
    if (type !== "card") return;
    setDragIds(baseIds);
    const copy = copies.get(String(a.id));
    if (copy) {
      refuse(
        refusedCells({
          row: copy.row,
          ownBucket: copy.bucket,
          ownLane: copy.lane,
          bucketIds: buckets.map((b) => b.id),
          lanes,
          canDrop: host.canDrop,
        }),
      );
    }
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (a.data.current?.type !== "card") return;
    if (!over) {
      setOverCell(null);
      return;
    }
    const id = String(a.id);
    const target = containerOf(String(over.id), dragIds ?? baseIds);
    setOverCell(target && !refusedRef.current.has(target) ? target : null);
    setDragIds((prev) => {
      if (!prev) return prev;
      const from = containerOf(id, prev);
      const to = containerOf(String(over.id), prev);
      if (!from || !to || from === to || refusedRef.current.has(to)) return prev;
      const list = prev[to] ?? [];
      const overIndex = list.indexOf(String(over.id));
      const translated = a.rect.current.translated;
      const below = translated && translated.top > over.rect.top + over.rect.height / 2;
      const at = overIndex < 0 ? list.length : overIndex + (below ? 1 : 0);
      return {
        ...prev,
        [from]: (prev[from] ?? []).filter((x) => x !== id),
        [to]: [...list.slice(0, at), id, ...list.slice(at)],
      };
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const id = String(a.id);
    const type = active?.type;
    const out = refusedRef.current;
    const current = dragIds ?? baseIds;
    reset();
    if (type === "bucket") {
      const from = buckets.findIndex((b) => bucketDndId(b.id) === id);
      const to = over ? buckets.findIndex((b) => bucketDndId(b.id) === String(over.id)) : -1;
      const bucket = buckets[from];
      if (bucket && to >= 0 && from !== to) props.onMoveBucket(bucket.id, to);
      return;
    }
    if (!over) return;
    const copy = copies.get(id);
    const toKey = containerOf(String(over.id), current);
    const target = toKey ? cellMeta.get(toKey) : undefined;
    if (!copy || !toKey || !target || out.has(toKey)) return;
    let toCopies = current[toKey] ?? [];
    const oldIndex = toCopies.indexOf(id);
    const overIndex = toCopies.indexOf(String(over.id));
    if (oldIndex >= 0 && overIndex >= 0 && oldIndex !== overIndex) {
      toCopies = arrayMove(toCopies, oldIndex, overIndex);
    }
    const rowId = copy.row.__meta.id;
    const rowOf = (c: string) => copies.get(c)?.row.__meta.id ?? c;
    // The card's other copy in the target cell (it already had that lane) gives way to the dropped one.
    const toCellIds = toCopies.filter((c) => c === id || rowOf(c) !== rowId).map(rowOf);
    const fromCellIds = (baseIds[cellKey(copy.bucket, copy.lane)] ?? []).map(rowOf);
    const orders = new Map(
      shownCards.map((r) => [r.__meta.id, orderOf(r, opts.ticket_order_field)] as const),
    );
    const plan = planCellDrop({
      id: rowId,
      fromBucket: copy.bucket,
      fromLane: copy.lane,
      fromCellIds,
      toBucket: target.bucket,
      toLane: target.lane.key,
      toCellIds,
      bucketIds: (columns[target.bucket] ?? []).map((r) => r.__meta.id),
      orders,
    });
    if (!plan) return;
    const fromLane = lanes.find((l) => l.key === copy.lane);
    if (!fromLane) return;
    const value = laneValueAfter(kind, copy.row[field], fromLane, target.lane);
    props.onMove(plan, {
      patch: value === undefined ? {} : { [field]: value },
      fromLane: fromLane.value,
      toLane: target.lane.value,
    });
  };

  // --- render ----------------------------------------------------------------------
  const addSlot = opts.board.extendable_with_buckets && !readOnly;
  const template = `${LANE_HEAD} ${buckets.map(() => BUCKET_TRACK).join(" ")}${addSlot ? " auto" : ""}`;
  const activeCopy = active?.type === "card" ? copies.get(active.id) : undefined;
  const lastLane = lanes.at(-1)?.key;

  return (
    <div
      data-testid="kanban-lanes"
      data-board-id={props.boardId}
      data-lane-field={field}
      className="udc-kanban-lanes udc:grid udc:min-w-min udc:content-start udc:gap-x-3 udc:px-4 udc:pb-4"
      style={{ gridTemplateColumns: template }}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={reset}
      >
        <div
          className={cn(
            "udc:sticky udc:top-0 udc:z-20 udc:col-span-full udc:grid udc:grid-cols-subgrid udc:pt-3",
            LANES_SURFACE,
          )}
          data-testid="kanban-lanes-header"
        >
          <LaneCorner field={field} />
          <SortableContext
            items={buckets.map((b) => bucketDndId(b.id))}
            strategy={horizontalListSortingStrategy}
          >
            {buckets.map((bucket) => (
              <LaneColumnHead
                key={bucket.id}
                bucket={bucket}
                count={grid.bucketCounts[bucket.id] ?? 0}
                opts={opts}
                readOnly={readOnly}
                onRename={(name) => props.onRename(bucket.id, name)}
                onDelete={() => props.onDelete(bucket.id)}
              />
            ))}
          </SortableContext>
          {addSlot ? <AddBucketSlot onAdd={props.onAddBucket} /> : null}
        </div>
        {lanes.map((lane) => (
          <section
            key={lane.key}
            data-testid="kanban-lane"
            data-lane={lane.key}
            aria-label={lane.label}
            className="udc:col-span-full udc:grid udc:grid-cols-subgrid"
          >
            <LaneHead lane={lane} count={grid.laneCounts[lane.key] ?? 0} field={field} />
            {buckets.map((bucket) => {
              const key = cellKey(bucket.id, lane.key);
              return (
                <LaneCell
                  key={bucket.id}
                  bucket={bucket}
                  lane={lane}
                  copies={ids[key] ?? []}
                  rowOf={(c) => copies.get(c)?.row}
                  opts={opts}
                  schema={schema}
                  readOnly={readOnly}
                  hidePriority={isPriority}
                  last={lane.key === lastLane}
                  refused={refused.has(key)}
                  target={overCell === key}
                  pending={props.pendingAdds.filter(
                    (p) => p.bucketId === bucket.id && p.lane === lane.key,
                  )}
                  onOpen={props.onOpen}
                  onQuickAdd={(title) => props.onQuickAdd(bucket.id, title, lane)}
                />
              );
            })}
          </section>
        ))}
        <DragOverlay>
          {activeCopy ? (
            <div
              className={`${cardShellClass(
                opts.card.priority_field && !isPriority
                  ? priorityTone(
                      activeCopy.row[opts.card.priority_field],
                      schema.fields[opts.card.priority_field],
                    )
                  : null,
                opts,
              )} udc:rotate-2 udc:cursor-grabbing udc:shadow-xl udc:shadow-black/15`}
            >
              <KanbanCardBody
                row={activeCopy.row}
                opts={opts}
                schema={schema}
                hidePriority={isPriority}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

export { cellDndId };
