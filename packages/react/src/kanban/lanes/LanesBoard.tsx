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
import {
  bucketsFoldable,
  type KanbanOptions,
  type LaneFieldType,
  type Row,
  type SchemaDoc,
} from "@jsudc/core";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/i18n.js";
import { cn } from "../../lib/utils.js";
import type { LookupBatch } from "../../lookup/batch.js";
import { lookupColor, lookupLabel } from "../../lookup/label.js";
import type { BoardFolds } from "../folds.js";
import { type KanbanDrops, type KanbanHost, type KanbanLanesProp, NO_DROPS } from "../host.js";
import { cardShellClass, KanbanCardBody } from "../KanbanCard.js";
import { AddBucketSlot, bucketDndId, bucketMoves, type PendingAdd } from "../KanbanColumn.js";
import type { Landed } from "../landed.js";
import {
  type Bucket,
  type DropPlan,
  groupCards,
  orderOf,
  type PendingMove,
  priorityTone,
} from "../model.js";
import { lanesTemplate, phoneBucketWidth } from "../widths.js";
import { foldedNow, useLaneFolds } from "./fold.js";
import {
  cellDndId,
  LANES_SURFACE,
  LaneCell,
  type LaneCellProps,
  LaneColumnHead,
  LaneCorner,
  LaneHead,
  LaneHeadSurface,
  LanePicker,
} from "./LaneParts.js";
import { MoveToDialog, type MoveToRequest, type MoveToTarget } from "./MoveToDialog.js";
import {
  cellKey,
  copyId,
  dropCells,
  groupCells,
  type KanbanLane,
  lanesOf,
  laneValueAfter,
  planCellDrop,
} from "./model.js";

/** What a drop in a cell writes besides the order and the bucket: the lane field, and the lanes the host is told. */
export interface LaneMove {
  patch: Record<string, unknown>;
  fromLane: string | null;
  toLane: string | null;
  /** The key of the lane it lands in: the copy there carries `data-landed` (K3). */
  toKey: string;
}

export interface LanesBoardProps {
  /** The cards' collection (the lane count's noun). */
  collection: string;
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
  /** K3: the cards that have just landed, and the lane each landed in. */
  landed?: Landed | undefined;
  pendingAdds: readonly PendingAdd[];
  lanesProp: KanbanLanesProp | undefined;
  /** The board's folds, held by the renderer: one state with the plain board (K1). */
  folds: BoardFolds;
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

/**
 * Narrower than this (the board's container, not the viewport): one lane at a time, unless
 * `lanesNarrow` / `lanes.narrow` is `"grid"` (O6).
 */
const PHONE_WIDTH = 640;

type Active = { type: "card" | "bucket"; id: string } | null;

const NONE: ReadonlySet<string> = new Set();

const cellOf = (c: {
  id: string | number;
  data: { current?: Record<string, unknown> | undefined };
}) => (typeof c.data.current?.cell === "string" ? c.data.current.cell : null);

/**
 * A dragged column meets only columns. A dragged card meets the card under the pointer, else the
 * cell (or what is nearest: the keyboard has no pointer); in a cell holding cards, the nearest of
 * them. The cells refused to the card or folded (and their cards) are no targets.
 */
const lanesCollision =
  (closed: (cell: string) => boolean): CollisionDetection =>
  (args) => {
    if (args.active.data.current?.type === "bucket") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter(
          (c) => c.data.current?.type === "bucket",
        ),
      });
    }
    const containers = args.droppableContainers.filter((c) => {
      const cell = cellOf(c);
      return cell !== null && !closed(cell);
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

  // --- folds, the phone width, "Move to…" ------------------------------------------
  const folds = useLaneFolds({ folds: props.folds, field, lanesProp: props.lanesProp });
  // `board.buckets_foldable: false`: no column folds, nor a fold button (lanes still fold).
  const columnsFoldable = bucketsFoldable(opts.board, true);
  const laneKeys = useMemo(() => lanes.map((l) => l.key), [lanes]);
  const bucketIds = useMemo(() => buckets.map((b) => b.id), [buckets]);
  const folded = useMemo(
    () => foldedNow(folds.folded, columnsFoldable ? bucketIds : [], laneKeys),
    [folds.folded, columnsFoldable, bucketIds, laneKeys],
  );
  const allFolded = lanes.length > 0 && lanes.every((l) => folded.lanes.has(l.key));

  // The board's container (the renderer's scroll box), not the viewport: it may sit in a panel.
  const rootRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const box = rootRef.current?.parentElement;
    if (!box) return;
    const measure = () => {
      const w = box.clientWidth;
      // 0: no layout (jsdom, a hidden tab): keep what is drawn.
      if (w > 0) setNarrow(w < PHONE_WIDTH);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  // O6: `"grid"` keeps the wide board's grid in a narrow container; `"picker"` (default) is one lane.
  const narrowLayout = props.lanesProp?.lanesNarrow ?? lanesOpt?.narrow ?? "picker";
  const phone = narrow && narrowLayout === "picker";
  const phoneLane = lanes.find((l) => l.key === folds.phoneLane) ?? lanes[0];

  const [moveReq, setMoveReq] = useState<(MoveToRequest & { copy: string }) | null>(null);
  /** The card to focus once it is drawn where it was moved (`data-card-id` × `data-lane`). */
  const [focusWant, setFocusWant] = useState<{ row: string; lane: string } | null>(null);
  useEffect(() => {
    if (!focusWant) return;
    // After the dialog has given the focus back to where it was opened from.
    const timer = setTimeout(() => {
      const card = [
        ...(rootRef.current?.querySelectorAll<HTMLElement>('[data-testid="kanban-card"]') ?? []),
      ].find(
        (el) =>
          el.getAttribute("data-card-id") === focusWant.row &&
          el.getAttribute("data-lane") === focusWant.lane,
      );
      card?.focus();
      setFocusWant(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [focusWant]);

  const openMoveTo = (id: string) => {
    const copy = copies.get(id);
    if (!copy) return;
    setMoveReq({
      copy: id,
      title: String(copy.row[opts.card.title_field] ?? "") || copy.row.__meta.id,
      bucket: copy.bucket,
      lane: copy.lane,
      refused: dropsFor(copy).refused,
    });
  };

  const confirmMoveTo = (target: MoveToTarget) => {
    const req = moveReq;
    setMoveReq(null);
    const copy = req ? copies.get(req.copy) : undefined;
    const toKey = cellKey(target.bucket, target.lane);
    if (!req || !copy || req.refused.has(toKey)) return;
    const rowId = copy.row.__meta.id;
    // The cell without the card (or its other copy), the card at its top or its bottom.
    const others = (baseIds[toKey] ?? []).filter(
      (c) => (copies.get(c)?.row.__meta.id ?? c) !== rowId,
    );
    const toCopies = target.position === "top" ? [req.copy, ...others] : [...others, req.copy];
    // Where it goes is drawn open: its lane and its column unfold, a phone shows its lane.
    folds.open(target.lane, target.bucket);
    if (phone && target.lane !== phoneLane?.key) folds.setPhoneLane(target.lane);
    // J11: a move drawn at its origin until `beforeMove` answers keeps the card where it was.
    setFocusWant({ row: rowId, lane: host.pendingMove() === "origin" ? copy.lane : target.lane });
    commit(req.copy, toKey, toCopies);
  };

  // --- drag and drop ---------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  // The cells the host's `canDrop` (or a lane's `droppable`) refused the dragged card, and those
  // it warned about (J12): asked once, when the drag starts.
  const [drops, setDrops] = useState<KanbanDrops>(NO_DROPS);
  const refusedRef = useRef<ReadonlySet<string>>(NONE);
  const refuse = (next: KanbanDrops) => {
    refusedRef.current = next.refused;
    setDrops(next);
  };
  // A folded lane's or column's cells take no card, whatever the sensor finds.
  const foldedRef = useRef(folded);
  foldedRef.current = phone ? { lanes: NONE, columns: NONE } : folded;
  const foldedCell = (key: string) => {
    const meta = cellMeta.get(key);
    return meta
      ? foldedRef.current.lanes.has(meta.lane.key) || foldedRef.current.columns.has(meta.bucket)
      : false;
  };
  const closed = (key: string) => refusedRef.current.has(key) || foldedCell(key);
  const closedRef = useRef(closed);
  closedRef.current = closed;
  const collisionDetection = useMemo(() => lanesCollision((k) => closedRef.current(k)), []);

  const containerOf = (dndId: string, from: Record<string, string[]>) =>
    dndId.startsWith("cell:")
      ? dndId.slice(5)
      : (Object.keys(from).find((k) => from[k]?.includes(dndId)) ?? null);

  const reset = () => {
    setActive(null);
    setDragIds(null);
    setOverCell(null);
    refuse(NO_DROPS);
  };

  /** The cells a copy may not go to (a drag's and "Move to…"'s), and those warned about. */
  const dropsFor = (copy: { row: Row; bucket: string; lane: string }) =>
    dropCells({
      row: copy.row,
      ownBucket: copy.bucket,
      ownLane: copy.lane,
      bucketIds: buckets.map((b) => b.id),
      lanes,
      canDrop: host.canDrop,
    });

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const type = a.data.current?.type === "bucket" ? "bucket" : "card";
    setActive({ type, id: String(a.id) });
    setFocusWant(null);
    if (type !== "card") return;
    setDragIds(baseIds);
    const copy = copies.get(String(a.id));
    if (copy) refuse(dropsFor(copy));
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (a.data.current?.type !== "card") return;
    if (!over) {
      setOverCell(null);
      return;
    }
    const id = String(a.id);
    const target = containerOf(String(over.id), dragIds ?? baseIds);
    setOverCell(target && !closed(target) ? target : null);
    setDragIds((prev) => {
      if (!prev) return prev;
      const from = containerOf(id, prev);
      const to = containerOf(String(over.id), prev);
      if (!from || !to || from === to || closed(to)) return prev;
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
    const toKey = containerOf(String(over.id), current);
    if (!toKey || out.has(toKey) || foldedCell(toKey)) return;
    let toCopies = current[toKey] ?? [];
    const oldIndex = toCopies.indexOf(id);
    const overIndex = toCopies.indexOf(String(over.id));
    if (oldIndex >= 0 && overIndex >= 0 && oldIndex !== overIndex) {
      toCopies = arrayMove(toCopies, oldIndex, overIndex);
    }
    commit(id, toKey, toCopies);
  };

  /**
   * Write a copy's move to a cell, `toCopies` being the cell's copies with it where it lands: a
   * drop and "Move to…" alike — one `beforeMove`, one update (bucket, lane, order).
   */
  const commit = (id: string, toKey: string, toCopies: readonly string[]) => {
    const copy = copies.get(id);
    const target = cellMeta.get(toKey);
    if (!copy || !target) return;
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
      toKey: target.lane.key,
    });
  };

  // --- render ----------------------------------------------------------------------
  const addSlot = opts.board.extendable_with_buckets && !readOnly && !phone;
  // L1: the tracks are CSS variables (`widths.ts`), the options their fallbacks.
  const template = lanesTemplate({
    buckets: opts.buckets,
    folded: buckets.map((b) => folded.columns.has(b.id)),
    addSlot,
  });
  const activeCopy = active?.type === "card" ? copies.get(active.id) : undefined;
  const lastLane = lanes.at(-1)?.key;
  const uid = useId();
  const colNameId = (i: number) => `${uid}-col-${i}`;
  const laneLabelId = (i: number) => `${uid}-lane-${i}`;
  const moveTo = readOnly ? undefined : openMoveTo;

  const cellOf = (bucket: Bucket, lane: KanbanLane, extra: Partial<LaneCellProps>) => {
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
        refused={drops.refused.has(key)}
        warning={drops.warned.has(key)}
        target={overCell === key}
        landed={props.landed}
        pending={props.pendingAdds.filter((p) => p.bucketId === bucket.id && p.lane === lane.key)}
        onOpen={props.onOpen}
        onQuickAdd={(title) => props.onQuickAdd(bucket.id, title, lane)}
        onMoveTo={moveTo}
        {...extra}
      />
    );
  };

  const columnHead = (bucket: Bucket, i: number, phone: boolean) => {
    const isFolded = !phone && folded.columns.has(bucket.id);
    return (
      <LaneColumnHead
        key={bucket.id}
        bucket={bucket}
        count={grid.bucketCounts[bucket.id] ?? 0}
        opts={opts}
        readOnly={readOnly}
        onRename={(name) => props.onRename(bucket.id, name)}
        onDelete={() => props.onDelete(bucket.id)}
        moves={bucketMoves(
          Boolean(opts.board.buckets_sortable) && !readOnly,
          bucketIds,
          i,
          props.onMoveBucket,
        )}
        actions={host.bucketActions(bucket.row)}
        folded={isFolded}
        {...(phone
          ? { className: "udc:shrink-0" }
          : {
              ...(columnsFoldable ? { onFold: () => folds.setColumn(bucket.id, !isFolded) } : {}),
              nameId: colNameId(i),
              colIndex: i + 2,
            })}
      />
    );
  };

  const overlay = (
    <DragOverlay>
      {activeCopy ? (
        <div
          data-part="drag-overlay"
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
  );

  const dialog = (
    <MoveToDialog
      request={moveReq}
      buckets={buckets}
      lanes={lanes}
      onCancel={() => setMoveReq(null)}
      onConfirm={confirmMoveTo}
    />
  );

  const dnd = {
    sensors,
    collisionDetection,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDragCancel: reset,
  };

  // A phone-width container: one lane at a time, picked above; its columns scroll sideways.
  if (phone) {
    return (
      <div
        ref={rootRef}
        data-testid="kanban-lanes"
        data-board-id={props.boardId}
        data-lane-field={field}
        data-layout="phone"
        data-dragging={active?.type}
        className="udc-kanban-lanes udc:flex udc:w-full udc:min-w-0 udc:flex-col"
      >
        {phoneLane ? (
          <LanePicker
            lanes={lanes}
            counts={grid.laneCounts}
            value={phoneLane.key}
            onChange={folds.setPhoneLane}
          />
        ) : null}
        <DndContext {...dnd}>
          {phoneLane ? (
            <section
              data-testid="kanban-lane"
              data-lane={phoneLane.key}
              aria-label={phoneLane.label}
              className="udc-scroll-thin udc:flex udc:min-w-0 udc:items-start udc:gap-3 udc:overflow-x-auto udc:overscroll-x-contain udc:px-4 udc:pt-3 udc:pb-4"
            >
              <SortableContext
                items={buckets.map((b) => bucketDndId(b.id))}
                strategy={horizontalListSortingStrategy}
              >
                {buckets.map((bucket, i) => (
                  <div
                    key={bucket.id}
                    className="udc:flex udc:shrink-0 udc:flex-col"
                    style={{ width: phoneBucketWidth(opts.buckets) }}
                  >
                    {columnHead(bucket, i, true)}
                    {cellOf(bucket, phoneLane, { last: true })}
                  </div>
                ))}
              </SortableContext>
            </section>
          ) : null}
          {overlay}
        </DndContext>
        {dialog}
      </div>
    );
  }

  // An ARIA grid for its structure (rows, column and row headers, cells labelled by both); the
  // cards and buttons inside the cells are the tab stops, as on the plain board.
  return (
    // biome-ignore lint/a11y/useSemanticElements: a two-way board, not a table
    <div
      ref={rootRef}
      data-testid="kanban-lanes"
      data-board-id={props.boardId}
      data-lane-field={field}
      data-dragging={active?.type}
      role="grid"
      aria-rowcount={lanes.length + 1}
      aria-colcount={buckets.length + 1 + (addSlot ? 1 : 0)}
      className="udc-kanban-lanes udc:grid udc:min-w-min udc:content-start udc:justify-start udc:gap-x-3 udc:px-4 udc:pb-4"
      style={{ gridTemplateColumns: template }}
    >
      <DndContext {...dnd}>
        {/* biome-ignore lint/a11y/useFocusableInteractive: a grid row; its cells' cards take the focus */}
        {/* biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's */}
        <div
          role="row"
          aria-rowindex={1}
          className={cn(
            "udc:sticky udc:top-0 udc:z-20 udc:col-span-full udc:grid udc:grid-cols-subgrid udc:pt-3",
            LANES_SURFACE,
          )}
          style={{ gridRow: 1 }}
          data-testid="kanban-lanes-header"
        >
          <LaneCorner
            field={field}
            label={props.lanesProp?.cornerLabel}
            allFolded={allFolded}
            onFoldAll={() => folds.setLanes(laneKeys, !allFolded)}
          />
          <SortableContext
            items={buckets.map((b) => bucketDndId(b.id))}
            strategy={horizontalListSortingStrategy}
          >
            {buckets.map((bucket, i) => columnHead(bucket, i, false))}
          </SortableContext>
          {addSlot ? (
            // biome-ignore lint/a11y/useFocusableInteractive: its button is the tab stop
            // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's
            <div role="columnheader" aria-colindex={buckets.length + 2}>
              <AddBucketSlot onAdd={props.onAddBucket} />
            </div>
          ) : null}
        </div>
        {/* L2: one surface behind every lane head (the rows are placed: it spans them). */}
        {lanes.length > 0 ? <LaneHeadSurface rows={lanes.length} /> : null}
        {lanes.map((lane, li) => {
          const laneFolded = folded.lanes.has(lane.key);
          return (
            // biome-ignore lint/a11y/useFocusableInteractive: a grid row; its cells' cards take the focus
            // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's row, not a table's
            <div
              key={lane.key}
              role="row"
              aria-rowindex={li + 2}
              data-testid="kanban-lane"
              data-lane={lane.key}
              data-folded={laneFolded || undefined}
              aria-label={lane.label}
              className="udc:col-span-full udc:grid udc:grid-cols-subgrid"
              style={{ gridRow: li + 2 }}
            >
              <LaneHead
                lane={lane}
                count={grid.laneCounts[lane.key] ?? 0}
                field={field}
                folded={laneFolded}
                onFold={() => folds.setLane(lane.key, !laneFolded)}
                labelId={laneLabelId(li)}
                countLabel={opts.lanes?.count_label ? { collection: props.collection } : undefined}
              />
              {buckets.map((bucket, bi) =>
                cellOf(bucket, lane, {
                  laneFolded,
                  columnFolded: folded.columns.has(bucket.id),
                  grid: { labelledBy: `${colNameId(bi)} ${laneLabelId(li)}`, colIndex: bi + 2 },
                }),
              )}
            </div>
          );
        })}
        {overlay}
      </DndContext>
      {dialog}
    </div>
  );
}

export { cellDndId };
