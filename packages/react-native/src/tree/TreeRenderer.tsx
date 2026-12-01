// The tree renderer on React Native (spec 2026-11-30 §5.4, §8.4): one virtualized list of the
// visible nodes. The model is headless' and the web's: `buildTree` (a loaded tree), `lazyRootsQuery`
// and `lazyChildrenQuery` (a lazy one, a level read when its node opens), `useTreeExpand` (the
// expand state through the storage seam), `searchExpansion` and `highlightParts` (the search),
// `canDrop`, `planTreeDrop`, `siblingsQuery`, `reparentRequest` (a move), `replyRow` (a reply),
// `withMoves` (a moved node drawn at its new place until the lists are read again).
//
// Lazy branches. The list is flat, so a lazy level is read by a `LazyBranch` that draws nothing:
// one per open node, each the web's `useUdcCollection` (same queries, same cache keys), each
// reporting its rows up, where the flat list is built from them.
//
// Moves. A long-press lifts a node; the tree then takes the touch (the responder system, as the
// kanban's board), draws the node under the finger, marks the line it would go into or the gap
// above a line (`planTreeDrop`), and marks a line `canDrop` refuses; letting go there sends
// nothing. A long-press let go without moving opens the node menu, which is also the "⋮" at the
// line's end: Details (the record sheet), Rename, Reply and "Move to…" (a node picker, the no-drag
// path), each when the view and the source allow it.
import {
  type FilterNode,
  isVersionConflict,
  type Row,
  type TreeOptions,
  UdcError,
} from "@jsudc/core";
import {
  type BuiltTree,
  buildTree,
  busyMessage,
  canDrop,
  type DropTarget,
  dropParent,
  findMatchRanges,
  idOf,
  lazyChildrenQuery,
  lazyRootsQuery,
  type Moved,
  numberOf,
  parentOf,
  planTreeDrop,
  reparentRequest,
  replyRow,
  searchExpansion,
  siblingsQuery,
  type TreeExpand,
  udcKeys,
  useTreeExpand,
  useUdcAllRows,
  useUdcClient,
  useUdcCollection,
  useUdcMutate,
  withMoves,
} from "@jsudc/react/headless";
import { useI18n } from "@jsudc/react/i18n";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ListTreeIcon,
  MessageSquareReplyIcon,
  MoveIcon,
  PanelBottomOpenIcon,
  PencilIcon,
} from "lucide-react-native";
import {
  type ComponentProps,
  type ComponentRef,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  FlatList,
  type FlatListProps,
  type GestureResponderEvent,
  Keyboard,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { EmptyState, ErrorState, ListSkeleton } from "../data-view/states.js";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import { useToast } from "../kit/feedback.js";
import type { MenuItem } from "../kit/types.js";
import { useRowSurface } from "../record/RecordHost.js";
import { AllRowsStatus } from "../renderers/AllRowsStatus.js";
import type { RendererProps } from "../renderers/types.js";
import { useUdcTheme } from "../theme/theme.js";
import { MoveToNodeSheet } from "./MoveToNodeSheet.js";
import {
  type Branch,
  dropTargetAt,
  flattenVisible,
  type ItemFrame,
  moveChoices,
  sameTarget,
  type TreeItem,
} from "./model.js";
import { TreeLine, TreeRowContext, type TreeRowCtx, useNodeLabel } from "./TreeRow.js";

/** Within this many dp of the list's top or bottom a held node scrolls the list. */
const EDGE_ZONE = 48;
/** How far one step of that scroll goes, dp, and how often it steps, ms. */
const EDGE_STEP = 28;
const EDGE_EVERY_MS = 60;

/**
 * The `tree` tab.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function TreeRenderer(props: RendererProps) {
  const opts = props.describe.view.tree_options;
  const theme = useUdcTheme();
  const { t } = useI18n();
  if (!opts) {
    return (
      <View testID="tree-no-options" style={styles.message}>
        <Text style={{ color: theme.colors.mutedForeground }}>{t("APP", "TREE_NO_OPTIONS")}</Text>
      </View>
    );
  }
  return <Tree {...props} opts={opts} />;
}

type LazyReport = (parent: string, rows: Row[], loading: boolean) => void;

/** Where the lines' frames are recorded: the list's cells report their layout in its content. */
const FramesContext = createContext<((key: string, frame: ItemFrame | null) => void) | null>(null);

type CellProps = ComponentProps<NonNullable<FlatListProps<TreeItem>["CellRendererComponent"]>>;

/** A cell of the list that tells the tree where it is, for the drop under a finger. */
function TreeCell({ cellKey: _cellKey, children, onLayout, style, item, ...rest }: CellProps) {
  const record = useContext(FramesContext);
  useEffect(() => () => record?.(item.key, null), [record, item.key]);
  return (
    <View
      {...rest}
      testID={`tree-cell:${item.key}`}
      style={style}
      onLayout={(e) => {
        onLayout?.(e);
        const { y, height } = e.nativeEvent.layout;
        record?.(item.key, { y, height });
      }}
    >
      {children}
    </View>
  );
}

function Tree({
  collection,
  describe,
  filter,
  baseFilter,
  search,
  listSearch,
  filtered,
  onClearFilters,
  onCount,
  opts,
}: RendererProps & { opts: TreeOptions }) {
  const { Button, Menu } = useNativeUiKit();
  const theme = useUdcTheme();
  const c = theme.colors;
  const { t } = useI18n();
  const kt = useKitT();
  const toast = useToast();
  const client = useUdcClient();
  const qc = useQueryClient();
  const surface = useRowSurface();
  const labelOf = useNodeLabel();
  const { capabilities, schema, view } = describe;
  const lazy = opts.lazy;
  const term = search.trim();
  // The web's rules. highlight_and_expand on a loaded tree searches what it loaded; anything else
  // asks the server, which also answers a source that searches itself.
  const clientSearch = !lazy && opts.on_search.mode === "highlight_and_expand";
  const serverSearch = clientSearch ? undefined : listSearch;
  // A lazy tree lists the matches of a filter flat; a source search alone is such a filter too.
  const dataFilter: FilterNode | undefined = clientSearch
    ? baseFilter
    : (filter ?? (serverSearch === undefined ? undefined : { and: [] }));
  const highlight = opts.on_search.mode === "highlight_and_expand" ? term : "";

  // --- rows ------------------------------------------------------------------------------
  const all = useUdcAllRows({
    collection,
    filter: dataFilter,
    sort: opts.sibling_sort,
    capabilities,
    enabled: !lazy,
    refetchInterval: view.refresh_interval_ms,
    search: serverSearch,
  });
  const rootsQ = lazyRootsQuery(opts, dataFilter);
  const roots = useUdcCollection({
    collection,
    filter: rootsQ.filter,
    sort: rootsQ.sort ?? [],
    mode: "pages",
    pageLimit: rootsQ.limit,
    enabled: lazy,
    search: serverSearch,
  });
  const totalQ = useUdcCollection({
    collection,
    filter: dataFilter,
    mode: "pages",
    pageLimit: 1,
    enabled: lazy,
    search: serverSearch,
  });

  const [moved, setMoved] = useState<ReadonlyMap<string, Moved>>(new Map());
  const tree: BuiltTree = useMemo(
    () =>
      buildTree(
        all.rows.map((r) => {
          const m = moved.get(idOf(r));
          return m ? { ...r, [opts.parent_field]: m.parent, [opts.order_field]: m.order } : r;
        }),
        opts,
      ),
    [all.rows, moved, opts],
  );
  // A filtered lazy tree lists every match; those under a listed parent show when it opens.
  const lazyRoots = useMemo(() => {
    const ids = new Set(roots.rows.map(idOf));
    const top = roots.rows.filter((r) => {
      const p = parentOf(r, opts);
      return p === null || !ids.has(p);
    });
    return withMoves(top, null, moved, { opts });
  }, [roots.rows, moved, opts]);
  const lazyOrphans = useMemo(
    () => new Set(lazyRoots.filter((r) => parentOf(r, opts) !== null).map(idOf)),
    [lazyRoots, opts],
  );

  useEffect(() => {
    onCount(
      lazy
        ? totalQ.total === null
          ? null
          : { shown: lazyRoots.length, total: totalQ.total, unit: "nodes" }
        : all.total === null
          ? null
          : { shown: all.rows.length, total: all.rows.length, unit: "nodes" },
    );
  }, [onCount, lazy, lazyRoots.length, totalQ.total, all.rows.length, all.total]);
  useEffect(() => () => onCount(null), [onCount]);

  // --- lazy branches -------------------------------------------------------------------------
  const [branches, setBranches] = useState<ReadonlyMap<string, { rows: Row[]; loading: boolean }>>(
    new Map(),
  );
  const report: LazyReport = useCallback((parent, rows, loading) => {
    setBranches((m) => {
      const prev = m.get(parent);
      if (
        prev &&
        prev.loading === loading &&
        (prev.rows === rows || (prev.rows.length === 0 && rows.length === 0))
      ) {
        return m;
      }
      return new Map(m).set(parent, { rows, loading });
    });
  }, []);

  // --- expand state (with the search's own while there is a term): the web's ----------------
  const expand: TreeExpand = useTreeExpand(opts, collection);
  const expansion = useMemo(
    () =>
      clientSearch && term
        ? searchExpansion(tree, term, view.search?.fields ?? [opts.label_field], opts)
        : null,
    [clientSearch, term, tree, view.search?.fields, opts],
  );
  const [searchToggles, setSearchToggles] = useState<ReadonlyMap<string, boolean>>(new Map());
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new term starts from its own expansion
  useEffect(() => setSearchToggles(new Map()), [term]);
  // A filtered lazy tree lists matches at every depth: none is opened by default.
  const defaultsOn = !(lazy && dataFilter !== undefined);
  const isOpen = useCallback(
    (id: string, depth: number) => {
      if (expansion) {
        const toggled = searchToggles.get(id);
        if (toggled !== undefined) return toggled;
        if (expansion.open.has(id)) return true;
        return !opts.on_search.collapse_others && expand.isOpen(id, depth);
      }
      return expand.isOpen(id, defaultsOn ? depth : Number.POSITIVE_INFINITY);
    },
    [expansion, searchToggles, opts.on_search.collapse_others, expand, defaultsOn],
  );
  const setOpen = useCallback(
    (id: string, open: boolean) => {
      if (expansion) setSearchToggles((m) => new Map(m).set(id, open));
      else expand.set(id, open);
    },
    [expansion, expand],
  );

  // --- what is drawn ---------------------------------------------------------------------------
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const topRows = lazy ? lazyRoots : tree.roots;
  const branchOf = useCallback(
    (id: string): Branch | undefined => {
      if (!lazy) return tree.children.get(id) ?? [];
      const b = branches.get(id);
      if (!b || (b.loading && b.rows.length === 0)) return "loading";
      return withMoves(b.rows, id, moved, { opts });
    },
    [lazy, tree, branches, moved, opts],
  );
  const items = useMemo(
    () =>
      flattenVisible({
        roots: topRows,
        branch: branchOf,
        hasChildren: (row) => {
          if (!lazy) return (tree.children.get(idOf(row))?.length ?? 0) > 0;
          const n = numberOf(row, opts.children_count_field) ?? 0;
          const id = idOf(row);
          return n > 0 || [...moved.values()].some((m) => m.parent === id);
        },
        count: (row) =>
          opts.children_count_field
            ? (numberOf(row, opts.children_count_field) ?? 0)
            : (tree.children.get(idOf(row))?.length ?? 0),
        isOpen,
        replyTo,
      }),
    [topRows, branchOf, lazy, tree, opts, moved, isOpen, replyTo],
  );
  const openLazy = useMemo(
    () =>
      lazy
        ? items.flatMap((i) =>
            i.kind === "node" && i.open ? [{ id: idOf(i.row), d: i.depth }] : [],
          )
        : [],
    [lazy, items],
  );
  const orphans = lazy ? lazyOrphans : tree.orphans;

  // What a flow reads (§7.8): the lines drawn, the open ones, the marked matches.
  const summary = useMemo(() => {
    const nodes = items.filter((i): i is Extract<TreeItem, { kind: "node" }> => i.kind === "node");
    const matches = highlight
      ? nodes.reduce((n, i) => n + findMatchRanges(labelOf(i.row, opts), highlight).length, 0)
      : 0;
    return { shown: nodes.length, open: nodes.filter((i) => i.open).length, matches };
  }, [items, highlight, labelOf, opts]);

  // --- writes ----------------------------------------------------------------------------------
  const can = {
    rename: opts.interactive.rename && capabilities.mutate,
    reply: opts.interactive.reply && capabilities.mutate,
    reparent: opts.interactive.reparent && capabilities.mutate && capabilities.tree_reparent,
  };
  const mutate = useUdcMutate(collection);
  const fail = useCallback(
    (err: unknown, title: string) => {
      const busy = busyMessage(err, t);
      if (busy) {
        toast.show({ message: `${busy.title}: ${busy.description}`, tone: "warning" });
      } else if (isVersionConflict(err)) {
        toast.show({
          message: `${t("APP", "TREE_CONFLICT_TITLE")}. ${t("APP", "TREE_CONFLICT_BODY")}`,
          tone: "warning",
        });
      } else {
        toast.show({ message: `${title}: ${(err as Error).message}`, tone: "danger" });
      }
    },
    [toast, t],
  );

  const [renaming, setRenaming] = useState<string | null>(null);
  const rename = (row: Row, label: string | null) => {
    setRenaming(null);
    if (label === null) return;
    mutate
      .mutateAsync({
        op: "update",
        id: idOf(row),
        row: { [opts.label_field]: label },
        expected_version: row.__meta.version,
      })
      .catch((err: unknown) => fail(err, t("APP", "TREE_RENAME_FAILED")));
  };

  const reply = async (parent: Row, text: string) => {
    const siblings = lazy
      ? (branches.get(idOf(parent))?.rows ?? [])
      : (tree.children.get(idOf(parent)) ?? []);
    try {
      await mutate.mutateAsync({
        op: "insert",
        row: replyRow(opts, schema, parent, siblings, text, new Date()),
      });
      setReplyTo(null);
      setOpen(idOf(parent), true);
    } catch (err) {
      fail(err, t("APP", "TREE_REPLY_FAILED"));
      throw err;
    }
  };

  /** Every loaded row (moved ones at their new place): what a drop is checked against. */
  const loadedRows = (): Map<string, Row> => {
    if (!lazy) return new Map(tree.byId);
    const map = new Map<string, Row>();
    for (const r of roots.rows) map.set(idOf(r), r);
    for (const b of branches.values()) for (const r of b.rows) map.set(idOf(r), r);
    for (const m of moved.values()) {
      map.set(idOf(m.row), {
        ...m.row,
        [opts.parent_field]: m.parent,
        [opts.order_field]: m.order,
      });
    }
    return map;
  };

  const siblingOrders = async (parent: string | null) => {
    const q = siblingsQuery(opts, parent);
    const res = await client.list({ collection, ...q, page: { limit: q.limit } });
    return res.rows.map((r) => ({ id: idOf(r), order: numberOf(r, opts.order_field), row: r }));
  };

  /** A drop, or "Move to…": the web's move (optimistic, a collision reindexes and plans again). */
  const move = async (dragId: string, target: DropTarget, rowsById: ReadonlyMap<string, Row>) => {
    if (!canDrop(dragId, target, rowsById, opts)) return;
    const parent = dropParent(target, rowsById, opts);
    const row = rowsById.get(dragId);
    if (parent === undefined || !row) return;
    const above = numberOf(rowsById.get(target.id), opts.order_field);
    const provisional =
      target.kind === "before" && above !== null ? above - 0.5 : Number.MAX_SAFE_INTEGER;
    setMoved((m) => new Map(m).set(dragId, { row, parent, order: provisional }));
    if (parent !== null) setOpen(parent, true);
    try {
      let siblings = await siblingOrders(parent);
      let plan = planTreeDrop(dragId, target, parent, siblings);
      let version = row.__meta.version;
      if (plan.collision) {
        if (parent === null) throw new UdcError("internal", t("APP", "TREE_NO_ROOM"));
        await client.reindex({
          collection,
          scope: { [opts.parent_field]: parent },
          order_field: opts.order_field,
        });
        siblings = await siblingOrders(parent);
        plan = planTreeDrop(dragId, target, parent, siblings);
        if (plan.collision) throw new UdcError("internal", t("APP", "TREE_NO_ROOM"));
        version = siblings.find((s) => s.id === dragId)?.row.__meta.version ?? version;
      }
      await client.treeReparent(reparentRequest(collection, opts, plan, version));
    } catch (err) {
      fail(err, t("APP", "TREE_MOVE_FAILED"));
    } finally {
      await qc.invalidateQueries({ queryKey: udcKeys.lists(collection) });
      setMoved((m) => {
        const next = new Map(m);
        next.delete(dragId);
        return next;
      });
    }
  };

  // --- the node menu and "Move to…" -------------------------------------------------------------
  const [menuRow, setMenuRow] = useState<Row | null>(null);
  const [moveRow, setMoveRow] = useState<{ row: Row; rowsById: Map<string, Row> } | null>(null);
  const menuItems: MenuItem[] = menuRow
    ? [
        ...(surface
          ? [
              {
                key: "details",
                label: t("APP", "TREE_DETAILS"),
                icon: PanelBottomOpenIcon,
                onPress: () => surface.openRecord(menuRow),
              },
            ]
          : []),
        ...(can.rename
          ? [
              {
                key: "rename",
                label: t("APP", "TREE_RENAME"),
                icon: PencilIcon,
                onPress: () => setRenaming(idOf(menuRow)),
              },
            ]
          : []),
        ...(can.reply
          ? [
              {
                key: "reply",
                label: t("APP", "TREE_REPLY"),
                icon: MessageSquareReplyIcon,
                onPress: () => setReplyTo(idOf(menuRow)),
              },
            ]
          : []),
        ...(can.reparent
          ? [
              {
                key: "move",
                label: kt("MOVE_TO"),
                icon: MoveIcon,
                onPress: () => setMoveRow({ row: menuRow, rowsById: loadedRows() }),
              },
            ]
          : []),
      ]
    : [];
  const choices = useMemo(() => {
    if (!moveRow) return [];
    const kids = (id: string): readonly Row[] => {
      const b = branchOf(id);
      return b === "loading" || b === undefined ? [] : b;
    };
    return moveChoices(idOf(moveRow.row), topRows, kids, moveRow.rowsById, opts);
  }, [moveRow, topRows, branchOf, opts]);

  // --- drag ------------------------------------------------------------------------------------
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const listRef = useRef<FlatList<TreeItem>>(null);
  const frames = useRef(new Map<string, ItemFrame>());
  const recordFrame = useCallback((key: string, frame: ItemFrame | null) => {
    if (frame) frames.current.set(key, frame);
    else frames.current.delete(key);
  }, []);
  const scrollY = useRef(0);
  const listHeight = useRef(0);
  /** Where the list starts in the tree's root (under the toolbar), dp. */
  const listTop = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const dragRef = useRef<{ id: string; rowsById: Map<string, Row> } | null>(null);
  const [lifted, setLifted] = useState<Row | null>(null);
  const [over, setOver] = useState<TreeRowCtx["over"]>(null);
  const overRef = useRef<TreeRowCtx["over"]>(null);
  const granted = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const grabY = useRef(0);
  const fingerY = useRef(0);
  const liftedY = useRef(new Animated.Value(0)).current;
  const edgeTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const track = (y: number) => {
    const d = dragRef.current;
    if (!d) return;
    const target = dropTargetAt(
      y - listTop.current + scrollY.current,
      itemsRef.current,
      frames.current,
    );
    const next =
      target && !(target.kind === "into" && target.id === d.id)
        ? { target, ok: canDrop(d.id, target, d.rowsById, opts) }
        : null;
    const prev = overRef.current;
    if (prev === next || (prev && next && sameTarget(prev.target, next.target))) return;
    overRef.current = next;
    setOver(next);
  };

  const stopEdge = () => {
    if (edgeTimer.current) clearInterval(edgeTimer.current);
    edgeTimer.current = null;
  };

  /** A held node near the list's top or bottom scrolls it, a step at a time. */
  const edge = (rootY: number) => {
    const y = rootY - listTop.current;
    const dir = y < EDGE_ZONE ? -1 : y > listHeight.current - EDGE_ZONE ? 1 : 0;
    if (dir === 0 || listHeight.current === 0) return stopEdge();
    if (edgeTimer.current) return;
    edgeTimer.current = setInterval(() => {
      const at = fingerY.current - listTop.current;
      const d = at < EDGE_ZONE ? -1 : at > listHeight.current - EDGE_ZONE ? 1 : 0;
      if (d === 0 || !dragRef.current) return stopEdge();
      const next = Math.max(0, scrollY.current + d * EDGE_STEP);
      if (next === scrollY.current) return;
      scrollY.current = next;
      listRef.current?.scrollToOffset({ offset: next, animated: false });
      latest.current.track(fingerY.current);
    }, EDGE_EVERY_MS);
  };

  const follow = (pageY: number) => {
    const y = pageY - origin.current.y;
    fingerY.current = y;
    liftedY.setValue(y - grabY.current);
    track(y);
    edge(y);
  };
  const latest = useRef({ follow, track });
  latest.current = { follow, track };

  const endDrag = () => {
    stopEdge();
    dragRef.current = null;
    overRef.current = null;
    granted.current = false;
    setLifted(null);
    setOver(null);
  };

  const longPress = (row: Row, e: GestureResponderEvent) => {
    if (!can.reparent || renaming !== null) {
      setMenuRow(row);
      return;
    }
    const { pageY, locationY } = e.nativeEvent;
    grabY.current = locationY ?? 0;
    granted.current = false;
    dragRef.current = { id: idOf(row), rowsById: loadedRows() };
    overRef.current = null;
    setLifted(row);
    setOver(null);
    const node = rootRef.current as unknown as {
      measure?: (
        cb: (x: number, y: number, w: number, h: number, px: number, py: number) => void,
      ) => void;
    } | null;
    const place = (px: number, py: number) => {
      origin.current = { x: px, y: py };
      latest.current.follow(pageY);
    };
    if (typeof node?.measure === "function")
      node.measure((_x, _y, _w, _h, px, py) => place(px ?? 0, py ?? 0));
    else place(origin.current.x, origin.current.y);
  };

  /** Let go before the tree took the touch: a long-press, not a drag; it opens the node menu. */
  const pressOut = (row: Row) => {
    if (!dragRef.current || granted.current) return;
    endDrag();
    setMenuRow(row);
  };

  const drop = () => {
    const d = dragRef.current;
    const o = overRef.current;
    endDrag();
    if (!d || !o?.ok) return;
    void move(d.id, o.target, d.rowsById);
  };

  useEffect(
    () => () => {
      if (edgeTimer.current) clearInterval(edgeTimer.current);
    },
    [],
  );

  // --- a field that opens in the list stays in sight ------------------------------------------
  // The reply composer and the rename field focus themselves; the keyboard then covers the lower
  // half of the list. Their line is scrolled into the upper part, now and once the keyboard is up.
  const editingKey = replyTo !== null ? `r:${replyTo}` : renaming !== null ? `n:${renaming}` : null;
  useEffect(() => {
    if (editingKey === null) return;
    const reveal = () => {
      const index = itemsRef.current.findIndex((i) => i.key === editingKey);
      if (index >= 0) listRef.current?.scrollToIndex({ index, viewPosition: 0.2, animated: true });
    };
    const timer = setTimeout(reveal, 50);
    const shown = Keyboard.addListener("keyboardDidShow", reveal);
    return () => {
      clearTimeout(timer);
      shown.remove();
    };
  }, [editingKey]);

  // --- render ----------------------------------------------------------------------------------
  const rowCtx: TreeRowCtx = {
    opts,
    rowColor: view.row_color,
    term: highlight,
    orphans,
    can,
    renaming,
    lifted: lifted ? idOf(lifted) : null,
    over,
    toggle: setOpen,
    press: (row, hasChildren, open) => {
      if (hasChildren) setOpen(idOf(row), !open);
      else surface?.openRecord(row);
    },
    openMenu: setMenuRow,
    longPress,
    pressOut,
    rename,
    reply,
    cancelReply: () => setReplyTo(null),
  };

  const loading = lazy ? roots.isLoading : all.isLoading;
  const error = lazy ? roots.error : all.error;

  return (
    <TreeRowContext.Provider value={rowCtx}>
      <FramesContext.Provider value={recordFrame}>
        <View
          ref={rootRef}
          testID="tree"
          style={styles.root}
          onMoveShouldSetResponderCapture={() => dragRef.current !== null}
          onResponderGrant={(e) => {
            granted.current = true;
            latest.current.follow(e.nativeEvent.pageY);
            return true;
          }}
          onResponderMove={(e) => latest.current.follow(e.nativeEvent.pageY)}
          onResponderRelease={drop}
          onResponderTerminate={endDrag}
          onResponderTerminationRequest={() => false}
        >
          {lazy ? null : <AllRowsStatus result={all} />}
          <View style={[styles.toolbar, { borderBottomColor: c.border }]}>
            {lazy ? null : (
              <Button
                testID="tree-expand-all"
                size="sm"
                variant="ghost"
                icon={ChevronsUpDownIcon}
                label={t("APP", "TREE_EXPAND_ALL")}
                onPress={() => {
                  setSearchToggles(new Map([...tree.children.keys()].map((id) => [id, true])));
                  expand.expandAll([...tree.children.keys()]);
                }}
              />
            )}
            <Button
              testID="tree-collapse-all"
              size="sm"
              variant="ghost"
              icon={ChevronsDownUpIcon}
              label={t("APP", "TREE_COLLAPSE_ALL")}
              onPress={() => {
                setSearchToggles(new Map([...tree.children.keys()].map((id) => [id, false])));
                expand.collapseAll();
              }}
            />
            <View
              testID="tree-summary"
              accessible
              accessibilityLabel={kt("TREE_SUMMARY", summary)}
              style={styles.summary}
            />
          </View>
          {lazy
            ? openLazy.map((n) => (
                <LazyBranch
                  key={n.id}
                  parent={n.id}
                  collection={collection}
                  opts={opts}
                  filter={dataFilter}
                  search={serverSearch}
                  report={report}
                />
              ))
            : null}
          {error ? (
            <ErrorState
              error={error}
              onRetry={() => void (lazy ? roots.refetch() : all.refetch())}
            />
          ) : loading ? (
            <ListSkeleton />
          ) : topRows.length === 0 ? (
            <EmptyState collection={collection} filtered={filtered} onClear={onClearFilters} />
          ) : (
            <FlatList
              ref={listRef}
              testID="tree-root"
              accessibilityLabel={t("COLLECTIONS", collection)}
              data={items}
              keyExtractor={(i) => i.key}
              renderItem={({ item }) => <TreeLine item={item} />}
              extraData={rowCtx}
              CellRendererComponent={TreeCell}
              keyboardShouldPersistTaps="handled"
              scrollEnabled={lifted === null}
              scrollEventThrottle={32}
              onScrollToIndexFailed={({ index, averageItemLength }) =>
                listRef.current?.scrollToOffset({
                  offset: Math.max(0, index * averageItemLength - 80),
                  animated: true,
                })
              }
              onScroll={(e) => {
                scrollY.current = e.nativeEvent.contentOffset.y;
              }}
              onLayout={(e) => {
                listHeight.current = e.nativeEvent.layout.height;
                listTop.current = e.nativeEvent.layout.y;
              }}
              initialNumToRender={20}
              windowSize={11}
              style={styles.list}
            />
          )}
          {lifted ? (
            <Animated.View
              testID="tree-lifted"
              pointerEvents="none"
              style={[
                styles.lifted,
                {
                  backgroundColor: c.surfaceRaised,
                  borderColor: c.borderStrong,
                  borderRadius: theme.radius,
                  shadowColor: c.shadowPin.slice(0, 7),
                  transform: [{ translateY: liftedY }],
                },
              ]}
            >
              <ListTreeIcon size={16} color={c.mutedForeground} />
              <Text numberOfLines={1} style={{ color: c.foreground, fontSize: 15, flex: 1 }}>
                {labelOf(lifted, opts)}
              </Text>
            </Animated.View>
          ) : null}
        </View>
        <Menu
          testID="tree-node-menu"
          open={menuRow !== null}
          onClose={() => setMenuRow(null)}
          {...(menuRow ? { title: labelOf(menuRow, opts) } : {})}
          items={menuItems}
        />
        <MoveToNodeSheet
          row={moveRow?.row}
          choices={choices}
          opts={opts}
          onClose={() => setMoveRow(null)}
          onMove={(row, parent) => {
            const rowsById = moveRow?.rowsById ?? loadedRows();
            void move(idOf(row), { kind: "into", id: idOf(parent) }, rowsById);
          }}
        />
      </FramesContext.Provider>
    </TreeRowContext.Provider>
  );
}

/** One level of a lazy tree, read while its node is open; it draws nothing and reports its rows. */
function LazyBranch({
  parent,
  collection,
  opts,
  filter,
  search,
  report,
}: {
  parent: string;
  collection: string;
  opts: TreeOptions;
  filter: FilterNode | undefined;
  search: string | undefined;
  report: LazyReport;
}) {
  const q = lazyChildrenQuery(opts, parent, filter);
  const res = useUdcCollection({
    collection,
    filter: q.filter,
    sort: q.sort ?? [],
    mode: "pages",
    pageLimit: q.limit,
    search,
  });
  useEffect(
    () => report(parent, res.rows, res.isLoading),
    [report, parent, res.rows, res.isLoading],
  );
  return null;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { flex: 1 },
  message: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 32 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  summary: { width: 1, height: 1, marginLeft: "auto" },
  lifted: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
