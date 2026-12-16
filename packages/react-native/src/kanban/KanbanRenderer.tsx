// The kanban renderer on React Native (spec 2026-11-30 §5.4, §8.4): the bucket rows as columns that
// snap sideways at about 85 % of the width (the next one peeking; on a tablet as many of
// `min_width_px` dp as fit), a page indicator under them, the cards in order. The model is
// headless' and the web's: `useKanbanBoard` (the board in `board`, its switcher in the toolbar),
// `bucketsOf`, `groupCards`, `planDrop`, `replanDrop` (inside `persistOrder`), `quickAddRow`,
// `newBucketRow`, `cardsFilter` (the data view's search, chips and filter tree narrow the cards).
//
// Moves. A long-press lifts a card (or, with `buckets_sortable`, a column by its header); the board
// then takes the touch (the responder system, as the row swipe: the lists stop scrolling under
// the finger), draws the card under the finger and the drop slot where it would land, and turns
// one column when the finger rests at the screen's edge. The drop is optimistic through
// `planDrop`; a collision reindexes the bucket and retries (`persistOrder`); a conflict is a
// toast; a drop on the card's own slot sends nothing. "Move to…" in the card menu (also a screen
// reader action) makes the same plan without a drag, and "Move left / right" in the column menu
// moves a column. `permissions.read_only` (or a source that cannot mutate) turns every write off.
import { isVersionConflict, type KanbanOptions, type Row } from "@jsudc/core";
import {
  boardFilter,
  bucketsOf,
  busyMessage,
  cardsFilter,
  type DropPlan,
  groupCards,
  isReadOnly,
  LookupBatchContext,
  newBucketRow,
  orderOf,
  type PendingMove,
  persistOrder,
  quickAddRow,
  udcKeys,
  useKanbanBoard,
  useKanbanHost,
  useLookupBatch,
  useUdcAllRows,
  useUdcClient,
  useUdcCollection,
  useUdcMutate,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { InfoIcon, MoveIcon, SquareKanbanIcon } from "lucide-react-native";
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { EmptyState, ErrorState } from "../data-view/states.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { useUdcTheme } from "../theme/theme.js";
import { cardTone, KanbanCardBody, KanbanCardColumnsProvider, useCardShell } from "./KanbanCard.js";
import { AddBucketSlot, KanbanColumn, type PendingAdd } from "./KanbanColumn.js";
import {
  BOARD_PAD,
  boardLayout,
  bucketOfCard,
  type CardFrame,
  type ColumnIds,
  columnAt,
  EDGE_DWELL_MS,
  edgeDirection,
  type MovePosition,
  pageCount,
  pageOf,
  planBucketMove,
  planCardMove,
  slotAt,
  slotOfPosition,
  slotY,
} from "./model.js";
import { CardDetailSheet, MoveToSheet } from "./sheets.js";

const MAX_BUCKETS = 500;
const NO_BUCKETS: ReadonlySet<string> = new Set();
/** Where a column's card list starts before it is measured: the header's height, dp. */
const HEADER_HEIGHT = 48;
/** The second turn back to a column whose field opened: after the keyboard's own scroll, ms. */
const SHOW_COLUMN_AGAIN_MS = 350;

type Drag = { kind: "card"; id: string; bucket: string } | { kind: "bucket"; id: string };
type Over = { kind: "card"; bucket: string; slot: number } | { kind: "bucket"; column: number };

const sameOver = (a: Over | null, b: Over | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    (a.kind === "card" && b.kind === "card"
      ? a.bucket === b.bucket && a.slot === b.slot
      : a.kind === "bucket" && b.kind === "bucket" && a.column === b.column));

/**
 * The `kanban` tab.
 */
export function KanbanRenderer(props: RendererProps) {
  const opts = props.describe.view.kanban_options;
  const theme = useUdcTheme();
  const { t } = useI18n();
  if (!opts) {
    return (
      <View testID="kanban-missing" style={styles.message}>
        <Text style={{ color: theme.colors.mutedForeground }}>{t("APP", "KANBAN_NO_OPTIONS")}</Text>
      </View>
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
  opts,
}: RendererProps & { opts: KanbanOptions }) {
  const { Skeleton, Menu } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  const client = useUdcClient();
  const qc = useQueryClient();
  const { schema, capabilities } = describe;
  const readOnly = isReadOnly(opts, capabilities);
  const board = useKanbanBoard(describe);
  const { boardId } = board;
  // The host's functions (`kanban` prop): beforeMove, canDrop, onCardOpen.
  const host = useKanbanHost(kanban);

  // --- data (the web's queries) -------------------------------------------------------------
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
  // Every card on the board, whatever the filter: the "of N" in the footer.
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

  // --- what is drawn ------------------------------------------------------------------------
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
  const columns = useMemo(
    () => groupCards(cardsQ.rows, buckets, opts, pendingMoves),
    [cardsQ.rows, buckets, opts, pendingMoves],
  );
  const rowById = useMemo(
    () => new Map(Object.values(columns).flatMap((rows) => rows.map((r) => [r.__meta.id, r]))),
    [columns],
  );
  const ids: ColumnIds = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(columns).map(([b, rows]) => [b, rows.map((r) => r.__meta.id)]),
      ),
    [columns],
  );
  const orders = useMemo(
    () => new Map([...rowById].map(([id, r]) => [id, orderOf(r, opts.ticket_order_field)])),
    [rowById, opts.ticket_order_field],
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [moveId, setMoveId] = useState<string | null>(null);
  // The columns the host's `canDrop` refused the card "Move to…" is open for.
  const [moveRefused, setMoveRefused] = useState<ReadonlySet<string>>(NO_BUCKETS);
  const bucketIds = buckets.map((b) => b.id);
  const refusedFor = (id: string) => {
    const row = rowById.get(id);
    return row ? host.refused(row, bucketOfCard(ids, id), bucketIds) : NO_BUCKETS;
  };
  const openMoveTo = (id: string) => {
    setMoveRefused(refusedFor(id));
    setMoveId(id);
  };
  const openCard = (row: Row) => {
    if (!host.openCard(row)) setDetailId(row.__meta.id);
  };

  // --- writes (the web's) -------------------------------------------------------------------
  const cardMutate = useUdcMutate(collection);
  const bucketMutate = useUdcMutate(opts.bucket_collection);

  const fail = useCallback(
    (err: unknown, title: string) => {
      const busy = busyMessage(err, t);
      if (busy) {
        toast.show({ message: `${busy.title}: ${busy.description}`, tone: "warning" });
      } else if (isVersionConflict(err)) {
        toast.show({
          message: `${t("APP", "KANBAN_CONFLICT_TITLE")}. ${t("APP", "KANBAN_CONFLICT_BODY")}`,
          tone: "warning",
        });
      } else {
        toast.show({ message: `${title}: ${(err as Error).message}`, tone: "danger" });
      }
    },
    [toast, t],
  );

  const moveCard = async (plan: DropPlan) => {
    const row = rowById.get(plan.id);
    const fromBucket = row ? String(row[opts.ticket_bucket_field] ?? "") : plan.bucketId;
    // J11: with `pendingMove: "origin"` the card stays in its column until `beforeMove` answers a
    // patch or "handled"; `false` (or a rejection) leaves the board as it is.
    let shown = !row || host.pendingMove() === "target";
    const draw = (order: number) => {
      if (shown) {
        setPendingMoves((m) => new Map(m).set(plan.id, { bucketId: plan.bucketId, order }));
      }
    };
    draw(plan.order);
    // A reindex, or a move the host wrote itself: the card lists are stale.
    let stale = plan.collision;
    try {
      const done = await persistOrder({
        client,
        collection,
        orderField: opts.ticket_order_field,
        scope: { [opts.ticket_bucket_field]: plan.bucketId },
        plan,
        version: row?.__meta.version,
        patch: plan.moved ? { [opts.ticket_bucket_field]: plan.bucketId } : {},
        mutate: (vars) => cardMutate.mutateAsync(vars),
        onOrder: draw,
        ...(row
          ? {
              confirm: async (order: number, patch: Record<string, unknown>) => {
                const answer = await host.beforeMove({
                  row,
                  fromBucket,
                  toBucket: plan.bucketId,
                  fromLane: null,
                  toLane: null,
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
    } catch (err) {
      fail(err, t("APP", "KANBAN_MOVE_FAILED"));
    } finally {
      if (stale) await qc.invalidateQueries({ queryKey: udcKeys.lists(collection) });
      setPendingMoves((m) => {
        const next = new Map(m);
        next.delete(plan.id);
        return next;
      });
    }
  };

  const moveBucket = async (id: string, toIndex: number) => {
    if (!boardId) return;
    const plan = planBucketMove(buckets, id, toIndex);
    if (!plan) return;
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

  const quickAdd = async (bucketId: string, title: string) => {
    if (!boardId) return;
    const key = ++addKey.current;
    setPendingAdds((p) => [...p, { key, bucketId, where: "bottom", title }]);
    try {
      await cardMutate.mutateAsync({
        op: "insert",
        row: quickAddRow(opts, {
          title,
          boardId,
          bucketId,
          orders: (columns[bucketId] ?? []).map((r) => orderOf(r, opts.ticket_order_field)),
          where: "bottom",
        }),
      });
    } catch (err) {
      fail(err, t("APP", "KANBAN_ADD_FAILED"));
    } finally {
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
        toast.show({ message: t("APP", "KANBAN_DELETE_NOT_EMPTY"), tone: "warning" });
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

  /** "Move to…": the same plan a drop makes. */
  const moveTo = (row: Row, toBucket: string, position: MovePosition) => {
    const id = row.__meta.id;
    if (moveRefused.has(toBucket)) return;
    const plan = planCardMove({
      id,
      ids,
      toBucket,
      slot: slotOfPosition(ids, id, toBucket, position),
      orders,
    });
    if (plan) void moveCard(plan);
  };

  // --- layout -------------------------------------------------------------------------------
  const window = useWindowDimensions();
  const [pane, setPane] = useState(window.width);
  const layout = boardLayout(pane, opts.buckets.min_width_px);
  const extendable = opts.board.extendable_with_buckets && !readOnly;
  const slots = buckets.length + (extendable ? 1 : 0);
  const pages = pageCount(slots, layout.perPage);
  const [page, setPage] = useState(0);
  const boardScroll = useRef<ScrollViewInstance>(null);
  const boardRef = useRef<ComponentRef<typeof View>>(null);
  const scrollX = useRef(0);
  const colScroll = useRef(new Map<string, number>());
  const cardsTop = useRef(new Map<string, number>());
  const frames = useRef(new Map<string, Map<string, CardFrame>>());

  const onBoardLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== pane) setPane(w);
  };

  // --- drag ---------------------------------------------------------------------------------
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const overRef = useRef<Over | null>(null);
  // The columns the host's `canDrop` refused the lifted card: asked once, when it is lifted.
  const [dropRefused, setDropRefused] = useState<ReadonlySet<string>>(NO_BUCKETS);
  const dropRefusedRef = useRef<ReadonlySet<string>>(NO_BUCKETS);
  const refuseDrops = (next: ReadonlySet<string>) => {
    dropRefusedRef.current = next;
    setDropRefused(next);
  };
  /** The board took the touch from the pressed card (a drag, not a long-press and let go). */
  const granted = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const grab = useRef({ x: 0, y: 0 });
  const finger = useRef({ x: 0, y: 0 });
  const lifted = useRef(new Animated.ValueXY()).current;
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const framesOf = (bucket: string, without: string | null): CardFrame[] => {
    const known = frames.current.get(bucket);
    return (ids[bucket] ?? [])
      .filter((id) => id !== without)
      .map((id) => known?.get(id))
      .filter((f): f is CardFrame => f !== undefined);
  };

  const setOverIf = (next: Over | null) => {
    if (sameOver(overRef.current, next)) return;
    overRef.current = next;
    setOver(next);
  };

  /** What is under the finger at `x`, `y` (dp from the board's top left). */
  const track = (x: number, y: number) => {
    const d = dragRef.current;
    if (!d) return;
    const column = columnAt(x, scrollX.current, layout, buckets.length);
    const bucket = buckets[column];
    if (!bucket) return setOverIf(null);
    if (d.kind === "bucket") return setOverIf({ kind: "bucket", column });
    if (dropRefusedRef.current.has(bucket.id)) return setOverIf(null);
    const top = BOARD_PAD + (cardsTop.current.get(bucket.id) ?? HEADER_HEIGHT);
    const inContent = y - top + (colScroll.current.get(bucket.id) ?? 0);
    setOverIf({
      kind: "card",
      bucket: bucket.id,
      slot: slotAt(inContent, framesOf(bucket.id, d.id)),
    });
  };

  const stopEdge = () => {
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    edgeTimer.current = null;
  };

  /** Resting at the screen's edge turns the board one column, again while the finger stays. */
  const edge = (x: number) => {
    if (edgeDirection(x, pane) === 0) return stopEdge();
    if (edgeTimer.current) return;
    edgeTimer.current = setTimeout(() => latest.current.turn(), EDGE_DWELL_MS);
  };

  const turn = () => {
    edgeTimer.current = null;
    if (!dragRef.current) return;
    const dir = edgeDirection(finger.current.x, pane);
    if (dir === 0) return;
    const at = pageOf(scrollX.current, layout.step, pages);
    const next = Math.max(0, Math.min(pages - 1, at + dir));
    if (next !== at) {
      scrollX.current = next * layout.step;
      setPage(next);
      boardScroll.current?.scrollTo({ x: next * layout.step, animated: true });
    }
    track(finger.current.x, finger.current.y);
    edge(finger.current.x);
  };

  const follow = (pageX: number, pageY: number) => {
    const x = pageX - origin.current.x;
    const y = pageY - origin.current.y;
    finger.current = { x, y };
    lifted.setValue({ x: x - grab.current.x, y: y - grab.current.y });
    track(x, y);
    edge(x);
  };

  /**
   * Back to column `index`'s page once the keyboard has moved things: a focused text field
   * scrolls the board to show itself on Android, off the snap.
   */
  const showColumn = (index: number) => {
    const at = Math.max(0, Math.min(pages - 1, index));
    const go = () => {
      scrollX.current = at * layout.step;
      setPage(at);
      boardScroll.current?.scrollTo({ x: at * layout.step, animated: true });
    };
    go();
    setTimeout(go, SHOW_COLUMN_AGAIN_MS);
  };

  const latest = useRef({ turn, follow });
  latest.current = { turn, follow };

  const lift = (d: Drag, e: GestureResponderEvent) => {
    const { pageX, pageY, locationX, locationY } = e.nativeEvent;
    grab.current = { x: locationX ?? 0, y: locationY ?? 0 };
    granted.current = false;
    dragRef.current = d;
    overRef.current = null;
    setDrag(d);
    setOver(null);
    const node = boardRef.current as unknown as {
      measure?: (
        cb: (x: number, y: number, w: number, h: number, px: number, py: number) => void,
      ) => void;
    } | null;
    const place = (px: number, py: number) => {
      origin.current = { x: px, y: py };
      latest.current.follow(pageX, pageY);
    };
    if (typeof node?.measure === "function")
      node.measure((_x, _y, _w, _h, px, py) => place(px ?? 0, py ?? 0));
    else place(origin.current.x, origin.current.y);
  };

  const endDrag = () => {
    stopEdge();
    dragRef.current = null;
    overRef.current = null;
    granted.current = false;
    setDrag(null);
    setOver(null);
    if (dropRefusedRef.current.size > 0) refuseDrops(NO_BUCKETS);
  };

  const drop = () => {
    const d = dragRef.current;
    const o = overRef.current;
    endDrag();
    if (!d || !o) return;
    if (d.kind === "card" && o.kind === "card") {
      if (dropRefused.has(o.bucket)) return;
      const plan = planCardMove({ id: d.id, ids, toBucket: o.bucket, slot: o.slot, orders });
      if (plan) void moveCard(plan);
    } else if (d.kind === "bucket" && o.kind === "bucket") {
      void moveBucket(d.id, o.column);
    }
  };

  /** The finger left the pressed card or header before the board took the touch: no drag. */
  const pressOut = () => {
    if (dragRef.current && !granted.current) endDrag();
  };
  useEffect(
    () => () => {
      if (edgeTimer.current) clearTimeout(edgeTimer.current);
    },
    [],
  );

  // --- lookups --------------------------------------------------------------------------------
  const lookups = useLookupBatch(cardsQ.rows, schema);

  // --- render ---------------------------------------------------------------------------------
  const error = cardsQ.error ?? bucketsQ.error;
  if (error && cardsQ.rows.length === 0) {
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void cardsQ.refetch();
          void bucketsQ.refetch();
        }}
      />
    );
  }
  if (!board.isLoading && boardId === null) {
    return (
      <View testID="kanban-no-board" style={styles.message}>
        <SquareKanbanIcon size={24} color={c.mutedForeground} />
        <Text style={{ color: c.mutedForeground }}>{t("APP", "KANBAN_NO_BOARD")}</Text>
      </View>
    );
  }

  const loading =
    board.isLoading || bucketsQ.isLoading || (cardsQ.isLoading && !cardsQ.rows.length);
  const noMatches = filtered && !loading && cardsQ.rows.length === 0;
  const liftedRow = drag?.kind === "card" ? rowById.get(drag.id) : undefined;
  const menuRow = menuId ? rowById.get(menuId) : undefined;
  const labels = {
    [opts.ticket_board_field]: new Map(board.boards.map((b) => [b.id, b.label])),
    [opts.ticket_bucket_field]: new Map(buckets.map((b) => [b.id, b.label])),
  };

  return (
    <LookupBatchContext.Provider value={lookups}>
      <KanbanCardColumnsProvider value={describe.view.columns}>
        <View testID="kanban" style={styles.root} onLayout={onBoardLayout}>
          <AllRowsStatus result={cardsQ} />
          {noMatches ? (
            <View style={styles.noMatches}>
              <EmptyState collection={collection} filtered onClear={onClearFilters} />
            </View>
          ) : null}
          <View
            ref={boardRef}
            testID="kanban-board"
            style={styles.board}
            onMoveShouldSetResponderCapture={() => dragRef.current !== null}
            onResponderGrant={(e) => {
              granted.current = true;
              latest.current.follow(e.nativeEvent.pageX, e.nativeEvent.pageY);
              // Blocks the native scroll views under the finger while the drag lasts.
              return true;
            }}
            onResponderMove={(e) => latest.current.follow(e.nativeEvent.pageX, e.nativeEvent.pageY)}
            onResponderRelease={drop}
            onResponderTerminate={endDrag}
            onResponderTerminationRequest={() => false}
          >
            <ScrollView
              ref={boardScroll}
              testID="kanban-scroll"
              horizontal
              style={styles.flex}
              contentContainerStyle={[
                styles.columns,
                { padding: BOARD_PAD, gap: layout.step - layout.columnWidth },
              ]}
              showsHorizontalScrollIndicator={false}
              snapToInterval={layout.step}
              snapToAlignment="start"
              decelerationRate="fast"
              disableIntervalMomentum
              scrollEnabled={drag === null}
              scrollEventThrottle={32}
              onScroll={(e) => {
                const x = e.nativeEvent.contentOffset.x;
                scrollX.current = x;
                const p = pageOf(x, layout.step, pages);
                if (p !== page) setPage(p);
              }}
            >
              {loading
                ? [0, 1].map((i) => (
                    <View
                      key={i}
                      testID="kanban-skeleton-column"
                      style={[
                        styles.skeleton,
                        {
                          width: layout.columnWidth,
                          backgroundColor: c.muted,
                          borderRadius: theme.radius * 1.75,
                        },
                      ]}
                    >
                      <Skeleton height={14} width="40%" />
                      {["a", "b", "c"].slice(0, 3 - i).map((k) => (
                        <Skeleton key={k} height={72} radius={theme.radius} />
                      ))}
                    </View>
                  ))
                : buckets.map((bucket, index) => {
                    const o = over?.kind === "card" && over.bucket === bucket.id ? over : null;
                    const liftedId = drag?.kind === "card" ? drag.id : null;
                    return (
                      <KanbanColumn
                        key={bucket.id}
                        bucket={bucket}
                        index={index}
                        count={buckets.length}
                        width={layout.columnWidth}
                        ids={ids[bucket.id] ?? []}
                        rowById={rowById}
                        opts={opts}
                        schema={schema}
                        readOnly={readOnly}
                        pending={pendingAdds.filter((p) => p.bucketId === bucket.id)}
                        liftedId={liftedId}
                        lifted={drag?.kind === "bucket" && drag.id === bucket.id}
                        dropRefused={drag?.kind === "card" && dropRefused.has(bucket.id)}
                        slotY={o ? slotY(o.slot, framesOf(bucket.id, liftedId)) : null}
                        dragging={drag !== null}
                        onScrollY={(y) => colScroll.current.set(bucket.id, y)}
                        onCardsLayout={(y) => cardsTop.current.set(bucket.id, y)}
                        onCardLayout={(id, frame) => {
                          const m = frames.current.get(bucket.id) ?? new Map<string, CardFrame>();
                          m.set(id, frame);
                          frames.current.set(bucket.id, m);
                        }}
                        onOpen={openCard}
                        onCardMenu={(row) => setMenuId(row.__meta.id)}
                        onMoveTo={(row) => openMoveTo(row.__meta.id)}
                        onLiftCard={(row, e) => {
                          const from = bucketOfCard(ids, row.__meta.id);
                          if (!from) return;
                          refuseDrops(refusedFor(row.__meta.id));
                          lift({ kind: "card", id: row.__meta.id, bucket: from }, e);
                        }}
                        onLiftColumn={(e) => lift({ kind: "bucket", id: bucket.id }, e)}
                        onPressOut={pressOut}
                        onQuickAdd={(title) => void quickAdd(bucket.id, title)}
                        onRename={(name) => renameBucket(bucket.id, name)}
                        onDelete={() => void deleteBucket(bucket.id)}
                        onMoveColumn={(to) => void moveBucket(bucket.id, to)}
                        actions={host.bucketActions(bucket.row)}
                        onEditing={() => showColumn(index)}
                      />
                    );
                  })}
              {!loading && extendable ? (
                <AddBucketSlot
                  width={layout.columnWidth}
                  onAdd={addBucket}
                  onEditing={() => showColumn(buckets.length)}
                />
              ) : null}
            </ScrollView>

            {over?.kind === "bucket" ? (
              <View
                testID="kanban-column-slot"
                pointerEvents="none"
                style={[
                  styles.columnSlot,
                  {
                    left: BOARD_PAD + over.column * layout.step - scrollX.current - 4,
                    backgroundColor: c.primary,
                  },
                ]}
              />
            ) : null}
            {liftedRow ? (
              <LiftedCard
                row={liftedRow}
                opts={opts}
                schema={schema}
                width={layout.columnWidth - 16}
                at={lifted}
              />
            ) : null}
          </View>

          {pages > 1 ? (
            <View
              testID="kanban-pages"
              accessibilityLabel={kt("KANBAN_PAGE", { n: page + 1, count: pages })}
              style={styles.pages}
            >
              {Array.from({ length: pages }, (_, i) => (
                <View
                  // biome-ignore lint/suspicious/noArrayIndexKey: one dot per page
                  key={i}
                  testID={i === page ? "kanban-page-dot-active" : "kanban-page-dot"}
                  style={[
                    styles.dot,
                    { backgroundColor: i === page ? c.primary : c.borderStrong },
                    i === page ? styles.dotActive : null,
                  ]}
                />
              ))}
            </View>
          ) : null}

          <Menu
            testID="kanban-card-actions"
            open={menuRow !== undefined}
            onClose={() => setMenuId(null)}
            {...(menuRow ? { title: String(menuRow[opts.card.title_field] ?? "") } : {})}
            items={[
              {
                key: "details",
                label: kt("DETAILS"),
                icon: InfoIcon,
                onPress: () => {
                  const row = menuId ? rowById.get(menuId) : undefined;
                  if (row) openCard(row);
                },
              },
              ...(readOnly
                ? []
                : [
                    {
                      key: "move",
                      label: kt("MOVE_TO"),
                      icon: MoveIcon,
                      onPress: () => menuId && openMoveTo(menuId),
                    },
                  ]),
            ]}
          />
          <MoveToSheet
            row={moveId ? rowById.get(moveId) : undefined}
            buckets={buckets}
            refused={moveRefused}
            ids={ids}
            rowById={rowById}
            opts={opts}
            onClose={() => setMoveId(null)}
            onMove={moveTo}
          />
          <CardDetailSheet
            row={detailId ? rowById.get(detailId) : undefined}
            describe={describe}
            collection={collection}
            labels={labels}
            onClose={() => setDetailId(null)}
          />
        </View>
      </KanbanCardColumnsProvider>
    </LookupBatchContext.Provider>
  );
}

/** The card under the finger while it is dragged. */
function LiftedCard({
  row,
  opts,
  schema,
  width,
  at,
}: {
  row: Row;
  opts: KanbanOptions;
  schema: RendererProps["describe"]["schema"];
  width: number;
  at: Animated.ValueXY;
}) {
  const theme = useUdcTheme();
  const shell = useCardShell(cardTone(row, opts, schema), opts);
  return (
    <Animated.View
      testID="kanban-lifted-card"
      pointerEvents="none"
      style={[
        styles.lifted,
        shell,
        {
          width,
          shadowColor: theme.colors.shadowPin.slice(0, 7),
          transform: [...at.getTranslateTransform(), { rotate: "2deg" }],
        },
      ]}
    >
      <KanbanCardBody row={row} opts={opts} schema={schema} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  board: { flex: 1 },
  noMatches: { maxHeight: 260 },
  columns: { alignItems: "stretch" },
  message: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 32 },
  skeleton: { padding: 12, gap: 10 },
  columnSlot: {
    position: "absolute",
    top: BOARD_PAD,
    bottom: BOARD_PAD,
    width: 4,
    borderRadius: 2,
  },
  lifted: {
    position: "absolute",
    left: 0,
    top: 0,
    borderWidth: 1,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  pages: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingBottom: 8,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotActive: { width: 14 },
});
