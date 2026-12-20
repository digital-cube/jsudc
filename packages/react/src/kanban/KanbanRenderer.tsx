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
  detectCollision,
  isVersionConflict,
  type KanbanOptions,
  type LaneFieldType,
  laneFieldType,
  orderBetween,
  type Row,
} from "@jsudc/core";
import { useQueryClient } from "@tanstack/react-query";
import { KanbanSquare } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { UdcLookupBatch, useLookupBatch } from "../lookup/batch.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { EmptyState, ErrorState } from "../table/states.js";
import { busyToast } from "../udc/busy.js";
import { useUdcAllRows, useUdcCollection, useUdcMutate } from "../udc/hooks.js";
import { udcKeys } from "../udc/keys.js";
import { useUdcClient } from "../udc/provider.js";
import { useUiKit } from "../ui-kit/context.js";
import { CardDetailDialog } from "./CardDetailDialog.js";
import { foldedColumnsNow, useBoardFolds } from "./folds.js";
import { type KanbanDrops, NO_DROPS, useKanbanHost } from "./host.js";
import { cardShellClass, KanbanCardBody, KanbanCardLookProvider } from "./KanbanCard.js";
import {
  AddBucketSlot,
  bucketDndId,
  bucketMoves,
  cardsContainerId,
  KanbanColumn,
  type PendingAdd,
  useEqualHeadHeights,
} from "./KanbanColumn.js";
import { useLanded } from "./landed.js";
import { LanesSelect } from "./lanes/LaneParts.js";
import { type LaneMove, LanesBoard } from "./lanes/LanesBoard.js";
import { type KanbanLane, laneQuickAddRow } from "./lanes/model.js";
import {
  type AddWhere,
  boardFilter,
  bucketsOf,
  cardsFilter,
  type DropPlan,
  groupCards,
  isReadOnly,
  newBucketRow,
  orderOf,
  type PendingMove,
  planDrop,
  priorityTone,
  quickAddRow,
} from "./model.js";
import { persistOrder } from "./persist.js";
import { useKanbanBoard } from "./useKanbanBoard.js";

const MAX_BUCKETS = 500;
/** Stable keys for the loading placeholders. */
const SKELETON_COLUMNS = ["s1", "s2", "s3", "s4"];

type Active = { type: "card" | "bucket"; id: string } | null;

const asBucketId = (dndId: string) => (dndId.startsWith("bucket:") ? dndId.slice(7) : null);

const NO_BUCKETS: ReadonlySet<string> = new Set();

/**
 * A dragged column only meets other columns. A dragged card meets the card
 * under the pointer, else what is nearest (the keyboard has no pointer); when
 * that is a column holding cards, the nearest of its cards instead, so a
 * drop always lands next to a card and not just "somewhere in the column".
 * The columns the host's `canDrop` refused and the folded ones (`refused()`,
 * read on each call) and their cards are no targets for a card.
 */
const collisionFor =
  (refused: () => ReadonlySet<string>): CollisionDetection =>
  (args) => {
    const out = refused();
    if (out.size === 0 || args.active.data.current?.type === "bucket") return collision(args);
    return collision({
      ...args,
      droppableContainers: args.droppableContainers.filter((c) => {
        const bucket =
          asBucketId(String(c.id)) ??
          String(c.data.current?.sortable?.containerId ?? "").replace(/^cards:/, "");
        return !out.has(bucket);
      }),
    });
  };

const collision: CollisionDetection = (args) => {
  if (args.active.data.current?.type === "bucket") {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => c.data.current?.type === "bucket",
      ),
    });
  }
  const within = pointerWithin(args);
  const hits = within.length > 0 ? within : closestCorners(args);
  const card = within.find((c) => !String(c.id).startsWith("bucket:"));
  if (card) return [card];
  const first = hits[0];
  const bucketId = first ? asBucketId(String(first.id)) : null;
  if (!first || !bucketId) return hits;
  const inColumn = args.droppableContainers.filter(
    (c) => c.data.current?.sortable?.containerId === cardsContainerId(bucketId),
  );
  if (inColumn.length === 0) return [first];
  return closestCenter({ ...args, droppableContainers: inColumn });
};

/** The `kanban` tab: buckets as columns, cards in order, drag and drop to move them. */
export function KanbanRenderer(props: RendererProps) {
  const opts = props.describe.view.kanban_options;
  const { t } = useI18n();
  if (!opts) {
    return (
      <div
        className="udc:p-8 udc:text-center udc:text-sm udc:text-muted-foreground"
        data-testid="kanban-missing"
      >
        {t("APP", "KANBAN_NO_OPTIONS")}
      </div>
    );
  }
  return <Board {...props} opts={opts} />;
}

function Board({
  collection,
  describe,
  filter,
  listSearch,
  filtered,
  onClearFilters,
  onCount,
  kanban,
  kanbanLanes,
  kanbanColumns,
  opts,
}: RendererProps & { opts: KanbanOptions }) {
  const { Skeleton, useToast } = useUiKit();
  const { t } = useI18n();
  const { toast } = useToast();
  const client = useUdcClient();
  const qc = useQueryClient();
  const { schema, capabilities } = describe;
  const readOnly = isReadOnly(opts, capabilities);
  const board = useKanbanBoard(describe);
  const { boardId } = board;
  const host = useKanbanHost(kanban);

  // --- lanes -----------------------------------------------------------------------
  // The host's `kanbanLanes.field` controls the lane field; without it the board keeps the
  // choice, starting at `lanes.field`. Not part of any query: a switch only redraws.
  const controlled = kanbanLanes?.field !== undefined;
  const [ownLaneField, setOwnLaneField] = useState<string | null>(opts.lanes?.field ?? null);
  const laneField = controlled ? (kanbanLanes?.field ?? null) : ownLaneField;
  const setLaneField = (next: string | null) => {
    if (!controlled) setOwnLaneField(next);
    kanbanLanes?.onFieldChange?.(next);
  };
  const laneChoices = controlled ? [] : (opts.lanes?.fields ?? []);
  const laneKind: LaneFieldType | null = laneField ? laneFieldType(schema.fields[laneField]) : null;
  // A lane field (the current one, or one the select offers) that cannot hold lanes.
  const badLaneField =
    laneField && !laneKind
      ? laneField
      : (laneChoices.find((f) => !laneFieldType(schema.fields[f])) ?? null);

  // --- data ------------------------------------------------------------------
  const bucketsQ = useUdcCollection({
    collection: opts.bucket_collection,
    ...(boardId ? { filter: { field: opts.bucket_filter_field, op: "eq", value: boardId } } : {}),
    sort: [{ field: opts.bucket_order_field }],
    mode: "pages",
    pageLimit: MAX_BUCKETS,
    enabled: boardId !== null,
  });
  const cardsQ = useUdcAllRows({
    collection,
    filter: boardId ? cardsFilter(opts, boardId, filter) : undefined,
    sort: [{ field: opts.ticket_order_field }],
    capabilities,
    enabled: boardId !== null,
    refetchInterval: describe.view.refresh_interval_ms,
    search: listSearch,
  });
  // Every card on the board, whatever the filter: the "of N" in the toolbar.
  const boardTotal = useUdcCollection({
    collection,
    ...(boardId ? { filter: boardFilter(opts, boardId) } : {}),
    mode: "pages",
    pageLimit: 1,
    enabled: boardId !== null,
  });

  useEffect(() => {
    onCount(boardId ? { shown: cardsQ.rows.length, total: boardTotal.total } : null);
  }, [onCount, boardId, cardsQ.rows.length, boardTotal.total]);
  useEffect(() => () => onCount(null), [onCount]);

  // --- what is drawn -------------------------------------------------------------
  const [pendingMoves, setPendingMoves] = useState<ReadonlyMap<string, PendingMove>>(new Map());
  const [pendingBuckets, setPendingBuckets] = useState<ReadonlyMap<string, number>>(new Map());
  const [pendingAdds, setPendingAdds] = useState<PendingAdd[]>([]);
  const addKey = useRef(0);

  const buckets = useMemo(
    () =>
      bucketsOf(
        bucketsQ.rows.map((r) =>
          pendingBuckets.has(r.__meta.id)
            ? { ...r, [opts.bucket_order_field]: pendingBuckets.get(r.__meta.id) }
            : r,
        ),
        opts,
      ),
    [bucketsQ.rows, pendingBuckets, opts],
  );
  const bucketIds = useMemo(() => buckets.map((b) => b.id), [buckets]);
  const columns = useMemo(
    () => groupCards(cardsQ.rows, buckets, opts, pendingMoves),
    [cardsQ.rows, buckets, opts, pendingMoves],
  );
  const rowById = useMemo(
    () => new Map(Object.values(columns).flatMap((rows) => rows.map((r) => [r.__meta.id, r]))),
    [columns],
  );
  const baseIds = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(columns).map(([b, rows]) => [b, rows.map((r) => r.__meta.id)]),
      ) as Record<string, string[]>,
    [columns],
  );

  // --- folds (K1) ------------------------------------------------------------------
  // One state for both boards: held here, so switching lanes on or off keeps it.
  const folds = useBoardFolds({
    collection,
    boardId: boardId ?? "",
    columnsProp: kanbanColumns,
    lanesProp: kanbanLanes,
  });
  const foldable = bucketsFoldable(opts.board, false);
  const folded = useMemo(
    () =>
      foldable
        ? foldedColumnsNow(
            folds.columns,
            buckets.map((b) => b.id),
          )
        : NO_BUCKETS,
    [foldable, folds.columns, buckets],
  );

  const [dragIds, setDragIds] = useState<Record<string, string[]> | null>(null);
  const [active, setActive] = useState<Active>(null);
  const ids = dragIds ?? baseIds;
  const [detailId, setDetailId] = useState<string | null>(null);

  // --- writes ------------------------------------------------------------------------
  const cardMutate = useUdcMutate(collection);
  // K3: the cards that have just landed (`data-landed`), for a host's one-time pulse.
  const { landed, land } = useLanded();
  const bucketMutate = useUdcMutate(opts.bucket_collection);

  const fail = useCallback(
    (err: unknown, title: string) => {
      const busy = busyToast(err, t);
      if (busy) {
        toast(busy);
      } else if (isVersionConflict(err)) {
        toast({
          variant: "warning",
          title: t("APP", "KANBAN_CONFLICT_TITLE"),
          description: t("APP", "KANBAN_CONFLICT_BODY"),
        });
      } else {
        toast({ variant: "danger", title, description: (err as Error).message });
      }
    },
    [toast, t],
  );

  const moveCard = async (plan: DropPlan, lane?: LaneMove) => {
    const row = rowById.get(plan.id);
    const fromBucket = row ? String(row[opts.ticket_bucket_field] ?? "") : plan.bucketId;
    // J11: with `pendingMove: "origin"` the card is drawn where it was until `beforeMove` answers
    // a patch or "handled"; `false` (or a rejection) leaves the board as it is.
    let shown = !row || host.pendingMove() === "target";
    const draw = (order: number) => {
      if (!shown) return;
      setPendingMoves((m) =>
        new Map(m).set(
          plan.id,
          lane
            ? { bucketId: plan.bucketId, order, patch: lane.patch }
            : { bucketId: plan.bucketId, order },
        ),
      );
    };
    draw(plan.order);
    // A reindex, or a move the host wrote itself: the card lists are stale.
    let stale = plan.collision;
    // The move went through (the kanban's update, the host's patch, or written by the host).
    let wentThrough = false;
    try {
      const done = await persistOrder({
        client,
        collection,
        orderField: opts.ticket_order_field,
        scope: { [opts.ticket_bucket_field]: plan.bucketId },
        plan,
        version: row?.__meta.version,
        patch: {
          ...(plan.moved ? { [opts.ticket_bucket_field]: plan.bucketId } : {}),
          ...lane?.patch,
        },
        mutate: (vars) => cardMutate.mutateAsync(vars),
        onOrder: draw,
        ...(row
          ? {
              confirm: async (order: number, patch: Record<string, unknown>) => {
                const answer = await host.beforeMove({
                  row,
                  fromBucket,
                  toBucket: plan.bucketId,
                  fromLane: lane?.fromLane ?? null,
                  toLane: lane?.toLane ?? null,
                  order,
                  patch,
                });
                if (!shown && !("skip" in answer && answer.skip === "cancel")) {
                  shown = true;
                  draw(order);
                }
                return answer;
              },
            }
          : {}),
      });
      stale = done.reindexed || done.skipped === "handled";
      wentThrough = done.skipped !== "cancel";
    } catch (err) {
      fail(err, t("APP", "KANBAN_MOVE_FAILED"));
    } finally {
      if (stale) await qc.invalidateQueries({ queryKey: udcKeys.lists(collection) });
      setPendingMoves((m) => {
        const next = new Map(m);
        next.delete(plan.id);
        return next;
      });
      // After the lists were read again: the card is drawn where it stays, and is marked there.
      if (wentThrough) land(plan.id, lane?.toKey ?? null);
    }
  };

  const moveBucket = async (id: string, toIndex: number) => {
    if (!boardId) return;
    const others = buckets.filter((b) => b.id !== id);
    const prevB = others[toIndex - 1] ?? null;
    const nextB = others[toIndex] ?? null;
    const prev = prevB?.order ?? null;
    const next = nextB?.order ?? null;
    const plan: DropPlan = {
      id,
      bucketId: id,
      moved: false,
      order: orderBetween(prev, next),
      collision: detectCollision(prev, next),
      prevId: prevB?.id ?? null,
      nextId: nextB?.id ?? null,
    };
    const draw = (order: number) => setPendingBuckets((m) => new Map(m).set(id, order));
    draw(plan.order);
    let reindexed = plan.collision;
    try {
      ({ reindexed } = await persistOrder({
        client,
        collection: opts.bucket_collection,
        orderField: opts.bucket_order_field,
        scope: { [opts.bucket_filter_field]: boardId },
        plan,
        version: buckets.find((b) => b.id === id)?.row.__meta.version,
        patch: {},
        mutate: (vars) => bucketMutate.mutateAsync(vars),
        onOrder: draw,
      }));
    } catch (err) {
      fail(err, t("APP", "KANBAN_MOVE_FAILED"));
    } finally {
      if (reindexed) {
        await qc.invalidateQueries({ queryKey: udcKeys.lists(opts.bucket_collection) });
      }
      setPendingBuckets((m) => {
        const n = new Map(m);
        n.delete(id);
        return n;
      });
    }
  };

  const quickAdd = async (
    bucketId: string,
    where: AddWhere,
    title: string,
    lane?: { field: string; kind: LaneFieldType; lane: KanbanLane },
  ) => {
    if (!boardId) return;
    const key = ++addKey.current;
    setPendingAdds((p) => [
      ...p,
      lane ? { key, bucketId, where, title, lane: lane.lane.key } : { key, bucketId, where, title },
    ]);
    const args = {
      title,
      boardId,
      bucketId,
      orders: (columns[bucketId] ?? []).map((r) => orderOf(r, opts.ticket_order_field)),
      where,
    };
    try {
      await cardMutate.mutateAsync({
        op: "insert",
        row: lane ? laneQuickAddRow(opts, { ...args, ...lane }) : quickAddRow(opts, args),
      });
    } catch (err) {
      fail(err, t("APP", "KANBAN_ADD_FAILED"));
    } finally {
      // The insert settles after the lists were refetched: the real card is drawn by now.
      setPendingAdds((p) => p.filter((x) => x.key !== key));
    }
  };

  const renameBucket = (id: string, name: string) => {
    const row = buckets.find((b) => b.id === id)?.row;
    bucketMutate
      .mutateAsync({
        op: "update",
        id,
        row: { [opts.bucket_label_field]: name },
        ...(row ? { expected_version: row.__meta.version } : {}),
      })
      .catch((err: unknown) => fail(err, t("APP", "KANBAN_RENAME_FAILED")));
  };

  const deleteBucket = async (id: string) => {
    try {
      // The column may look empty under a filter: ask the server.
      const left = await client.list({
        collection,
        filter: { field: opts.ticket_bucket_field, op: "eq", value: id },
        page: { limit: 1 },
      });
      if ((left.total ?? left.rows.length) > 0) {
        toast({ variant: "warning", title: t("APP", "KANBAN_DELETE_NOT_EMPTY") });
        return;
      }
      const row = buckets.find((b) => b.id === id)?.row;
      await bucketMutate.mutateAsync({
        op: "delete",
        id,
        ...(row ? { expected_version: row.__meta.version } : {}),
      });
    } catch (err) {
      fail(err, t("APP", "KANBAN_DELETE_FAILED"));
    }
  };

  const addBucket = (name: string) => {
    if (!boardId) return;
    bucketMutate
      .mutateAsync({ op: "insert", row: newBucketRow(opts, { name, boardId, buckets }) })
      .catch((err: unknown) => fail(err, t("APP", "KANBAN_ADD_FAILED")));
  };

  // --- drag and drop ---------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter stays free for opening the card.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const containerOf = (dndId: string, from: Record<string, string[]>) =>
    asBucketId(dndId) ?? Object.keys(from).find((b) => from[b]?.includes(dndId)) ?? null;

  // The columns the host's `canDrop` refused the dragged card, and those it warned about (J12):
  // asked once, when the drag starts.
  const [drops, setDrops] = useState<KanbanDrops>(NO_DROPS);
  const refusedRef = useRef<ReadonlySet<string>>(NO_BUCKETS);
  const refuse = (next: KanbanDrops) => {
    refusedRef.current = next.refused;
    setDrops(next);
  };
  // J12: the column the dragged card is over (`data-drop-target`), a refused or folded one never.
  const [overBucket, setOverBucket] = useState<string | null>(null);
  const endDrag = () => {
    setActive(null);
    setOverBucket(null);
    refuse(NO_DROPS);
  };
  // A folded column takes no card, whatever the sensor finds (the keyboard move skips it).
  const foldedRef = useRef(folded);
  foldedRef.current = folded;
  const closed = (bucket: string) =>
    refusedRef.current.has(bucket) || foldedRef.current.has(bucket);
  const collisionDetection = useMemo(
    () =>
      collisionFor(() =>
        foldedRef.current.size === 0
          ? refusedRef.current
          : new Set([...refusedRef.current, ...foldedRef.current]),
      ),
    [],
  );

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const type = a.data.current?.type === "bucket" ? "bucket" : "card";
    setActive({ type, id: String(a.id) });
    if (type !== "card") return;
    setDragIds(baseIds);
    const row = rowById.get(String(a.id));
    if (row) {
      const own = containerOf(String(a.id), baseIds);
      refuse(
        host.drops(
          row,
          own,
          buckets.map((b) => b.id),
        ),
      );
    }
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (a.data.current?.type !== "card") return;
    if (!over) {
      setOverBucket(null);
      return;
    }
    const id = String(a.id);
    const hovered = containerOf(String(over.id), dragIds ?? baseIds);
    setOverBucket(hovered && !closed(hovered) ? hovered : null);
    setDragIds((prev) => {
      if (!prev) return prev;
      const from = containerOf(id, prev);
      const to = containerOf(String(over.id), prev);
      if (!from || !to || from === to || closed(to)) return prev;
      const target = prev[to] ?? [];
      const overIndex = target.indexOf(String(over.id));
      const translated = a.rect.current.translated;
      const below = translated && translated.top > over.rect.top + over.rect.height / 2;
      const at = overIndex < 0 ? target.length : overIndex + (below ? 1 : 0);
      return {
        ...prev,
        [from]: (prev[from] ?? []).filter((x) => x !== id),
        [to]: [...target.slice(0, at), id, ...target.slice(at)],
      };
    });
  };

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const id = String(a.id);
    const type = active?.type;
    const out = refusedRef.current;
    endDrag();
    if (type === "bucket") {
      const from = buckets.findIndex((b) => bucketDndId(b.id) === id);
      const to = over ? buckets.findIndex((b) => bucketDndId(b.id) === String(over.id)) : -1;
      const bucketId = asBucketId(id);
      if (bucketId && from >= 0 && to >= 0 && from !== to) void moveBucket(bucketId, to);
      return;
    }
    const current = dragIds ?? baseIds;
    setDragIds(null);
    if (!over) return;
    const to = containerOf(String(over.id), current);
    const fromBucket = containerOf(id, baseIds);
    if (!to || !fromBucket || out.has(to) || foldedRef.current.has(to)) return;
    let toIds = current[to] ?? [];
    const oldIndex = toIds.indexOf(id);
    const overIndex = toIds.indexOf(String(over.id));
    if (oldIndex >= 0 && overIndex >= 0 && oldIndex !== overIndex) {
      toIds = arrayMove(toIds, oldIndex, overIndex);
    }
    const orders = new Map(
      [...rowById].map(([rid, r]) => [rid, orderOf(r, opts.ticket_order_field)] as const),
    );
    const plan = planDrop({
      id,
      fromBucket,
      fromIds: baseIds[fromBucket] ?? [],
      toBucket: to,
      toIds,
      orders,
    });
    if (plan) void moveCard(plan);
  };

  // The cards' lookup fields (assignees, the detail's fields): one batch for the board.
  const lookups = useLookupBatch(cardsQ.rows, schema);
  // `name_overflow: wrap`: every column header as tall as the tallest (the plain board, and the
  // lanes board's phone layout); the key names what changes the headers.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEqualHeadHeights(
    scrollRef,
    opts.buckets.name_overflow === "wrap",
    `${laneField ?? ""}|${board.isLoading || bucketsQ.isLoading || cardsQ.isLoading}|${buckets
      .map((b) => `${b.id}:${b.label}`)
      .join("|")}`,
  );

  // --- render ----------------------------------------------------------------------
  const error = cardsQ.error ?? bucketsQ.error;
  if (error && cardsQ.rows.length === 0) {
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void cardsQ.refetch();
          bucketsQ.refetch();
        }}
      />
    );
  }
  if (!board.isLoading && boardId === null) {
    return (
      <div
        data-testid="kanban-no-board"
        className="udc:flex udc:flex-col udc:items-center udc:gap-2 udc:px-6 udc:py-16 udc:text-center udc:text-sm udc:text-muted-foreground"
      >
        <KanbanSquare className="udc:size-6" />
        {t("APP", "KANBAN_NO_BOARD")}
      </div>
    );
  }

  const loading =
    board.isLoading || bucketsQ.isLoading || (cardsQ.isLoading && !cardsQ.rows.length);
  const activeRow = active?.type === "card" ? rowById.get(active.id) : undefined;
  const detail = detailId ? rowById.get(detailId) : undefined;
  const labels = {
    [opts.ticket_board_field]: new Map(board.boards.map((b) => [b.id, b.label])),
    [opts.ticket_bucket_field]: new Map(buckets.map((b) => [b.id, b.label])),
  };
  const noMatches = filtered && !loading && cardsQ.rows.length === 0;
  const onOpen = (row: Row) => {
    if (!host.openCard(row)) setDetailId(row.__meta.id);
  };
  // The lanes board draws in the same scroll container as the plain one: a switch keeps it.
  const lanesOn = laneField !== null && laneKind !== null && !badLaneField && !loading;

  return (
    <UdcLookupBatch value={lookups}>
      <KanbanCardLookProvider
        columns={describe.view.columns}
        renderCardBody={kanban?.renderCardBody}
        cardMenu={kanban?.cardMenu}
        cardMenuMoveTo={kanban?.cardMenuMoveTo}
        cardMenuIcon={kanban?.cardMenuIcon}
        cardMenuClassName={kanban?.cardMenuClassName}
      >
        <div
          className="udc-kanban udc:flex udc:min-h-0 udc:flex-1 udc:flex-col"
          data-testid="kanban"
          data-board-id={boardId ?? undefined}
          data-dragging={active?.type}
        >
          <AllRowsStatus result={cardsQ} />
          {laneChoices.length > 0 ? (
            <LanesSelect fields={laneChoices} value={laneField} onChange={setLaneField} />
          ) : null}
          {noMatches ? (
            <div className="udc:border-b udc:border-border">
              <EmptyState collection={collection} filtered onClear={onClearFilters} />
            </div>
          ) : null}
          {/*
          Lanes: no scroll anchoring. A card hovering a cell is drawn there, which may grow its
          lane; scrolled down, the browser would shift the board to keep what is on screen still,
          put the pointer over the next lane, move the card there, shrink the lane back, shift
          again — a loop React stops with "Maximum update depth exceeded" (TCKPFXRCM6).
        */}
          <div
            ref={scrollRef}
            data-testid="kanban-scroll"
            className={
              lanesOn
                ? "udc-scroll-thin udc:min-h-0 udc:min-w-0 udc:flex-1 udc:overflow-auto udc:overscroll-contain udc:bg-background udc:[overflow-anchor:none]"
                : "udc-scroll-thin udc:flex udc:min-h-0 udc:flex-1 udc:items-start udc:gap-3 udc:overflow-x-auto udc:overflow-y-hidden udc:bg-background/60 udc:p-4"
            }
          >
            {badLaneField ? (
              <div
                className="udc:flex-1 udc:p-8 udc:text-center udc:text-sm udc:text-muted-foreground"
                data-testid="kanban-lanes-invalid"
              >
                {t("APP", "KANBAN_LANES_INVALID", { field: badLaneField })}
              </div>
            ) : loading ? (
              SKELETON_COLUMNS.map((key, i) => (
                <div
                  key={key}
                  className="udc:flex udc:w-72 udc:shrink-0 udc:flex-col udc:gap-2 udc:rounded-xl udc:border udc:border-border udc:bg-muted/40 udc:p-3"
                >
                  <Skeleton className="udc:h-4 udc:w-24" />
                  {SKELETON_COLUMNS.slice(0, 3 - (i % 2)).map((card) => (
                    <Skeleton key={card} className="udc:h-20 udc:rounded-lg" />
                  ))}
                </div>
              ))
            ) : lanesOn && boardId && laneField && laneKind ? (
              <LanesBoard
                collection={collection}
                boardId={boardId}
                field={laneField}
                kind={laneKind}
                opts={opts}
                schema={schema}
                readOnly={readOnly}
                cards={cardsQ.rows}
                buckets={buckets}
                pendingMoves={pendingMoves}
                landed={landed}
                pendingAdds={pendingAdds}
                lanesProp={kanbanLanes}
                folds={folds}
                lookups={lookups}
                host={host}
                onMove={(plan, lane) => void moveCard(plan, lane)}
                onMoveBucket={(id, to) => void moveBucket(id, to)}
                onQuickAdd={(bucketId, title, lane) =>
                  void quickAdd(bucketId, "bottom", title, {
                    field: laneField,
                    kind: laneKind,
                    lane,
                  })
                }
                onRename={renameBucket}
                onDelete={(id) => void deleteBucket(id)}
                onAddBucket={addBucket}
                onOpen={onOpen}
              />
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={collisionDetection}
                onDragStart={onDragStart}
                onDragOver={onDragOver}
                onDragEnd={onDragEnd}
                onDragCancel={() => {
                  endDrag();
                  setDragIds(null);
                }}
              >
                <SortableContext
                  items={buckets.map((b) => bucketDndId(b.id))}
                  strategy={horizontalListSortingStrategy}
                >
                  {buckets.map((bucket, i) => (
                    <KanbanColumn
                      key={bucket.id}
                      bucket={bucket}
                      ids={ids[bucket.id] ?? []}
                      rowById={rowById}
                      opts={opts}
                      schema={schema}
                      readOnly={readOnly}
                      landed={landed}
                      dropRefused={drops.refused.has(bucket.id)}
                      dropWarning={drops.warned.has(bucket.id)}
                      dropTarget={overBucket === bucket.id}
                      folded={folded.has(bucket.id)}
                      {...(foldable
                        ? {
                            onFold: () => folds.setColumn(bucket.id, !folded.has(bucket.id)),
                          }
                        : {})}
                      pending={pendingAdds.filter((p) => p.bucketId === bucket.id)}
                      onOpen={(row: Row) => {
                        if (!host.openCard(row)) setDetailId(row.__meta.id);
                      }}
                      onQuickAdd={(where, title) => void quickAdd(bucket.id, where, title)}
                      onRename={(name) => renameBucket(bucket.id, name)}
                      onDelete={() => void deleteBucket(bucket.id)}
                      moves={bucketMoves(
                        Boolean(opts.board.buckets_sortable) && !readOnly,
                        bucketIds,
                        i,
                        (id, to) => void moveBucket(id, to),
                      )}
                      actions={host.bucketActions(bucket.row)}
                    />
                  ))}
                </SortableContext>
                {opts.board.extendable_with_buckets && !readOnly ? (
                  <AddBucketSlot onAdd={addBucket} />
                ) : null}
                <DragOverlay>
                  {activeRow ? (
                    <div
                      data-part="drag-overlay"
                      className={`${cardShellClass(
                        opts.card.priority_field
                          ? priorityTone(
                              activeRow[opts.card.priority_field],
                              schema.fields[opts.card.priority_field],
                            )
                          : null,
                        opts,
                      )} udc:rotate-2 udc:cursor-grabbing udc:shadow-xl udc:shadow-black/15`}
                    >
                      <KanbanCardBody row={activeRow} opts={opts} schema={schema} />
                    </div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            )}
          </div>
          <CardDetailDialog
            row={detail}
            describe={describe}
            collection={collection}
            labels={labels}
            onClose={() => setDetailId(null)}
          />
        </div>
      </KanbanCardLookProvider>
    </UdcLookupBatch>
  );
}
