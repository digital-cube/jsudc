// The kanban's host channel (TCKCRNTQPD): functions a host hands the kanban renderer through the
// data view's `kanban` prop, on the web and on React Native — the calendar's channel
// (`calendar/host.ts`) for the board. Everything declarative stays in `view.yaml`
// (`kanban_options`); this holds only what a YAML file cannot: code.
import type { ColumnColor, KanbanOptions, Row, SchemaDoc } from "@jsudc/core";
import { type ReactNode, useMemo, useRef } from "react";

/** One card drop the kanban is about to write, as `beforeMove` is asked about it. */
export interface KanbanMove {
  /** The card as the board draws it. */
  row: Row;
  /** The bucket (column) id the card was in. */
  fromBucket: string;
  /** The bucket id it was dropped in: the same as `fromBucket` for a reorder inside a column. */
  toBucket: string;
  /**
   * The lane the card was dragged from (the lanes board): the lane's value, `null` for the
   * no-value lane and on the plain board.
   */
  fromLane: string | null;
  /** The lane it was dropped in: `null` for the no-value lane and on the plain board. */
  toLane: string | null;
  /** The order the kanban would write (after a reindex, the order planned on the new numbers). */
  order: number;
  /**
   * What the kanban would send (`update`'s `row`): the order, the bucket field when it changed,
   * and the lane field (its whole new value; an array field's full new array) when the lane did.
   */
  patch: Record<string, unknown>;
}

/**
 * `beforeMove`'s answer: a patch — sent in place of the kanban's, with the row's id and version,
 * in one `update` —, `false` — nothing is sent, the card goes back where it was — or
 * `"handled"` — the host wrote the move itself; nothing is sent and the cards are listed again.
 */
export type KanbanMoveAnswer = Record<string, unknown> | false | "handled";

/**
 * `canDrop`'s answer for one bucket (or lanes-board cell): `true` takes the drop, `false` refuses
 * it (`data-drop-refused`), `"warn"` (J12) takes it and marks the column or cell with
 * `data-drop-warning` for the whole drag.
 */
export type KanbanDropAnswer = boolean | "warn";

/**
 * J11. Where a dropped card is drawn while `beforeMove` is pending: `"target"` (the default) where
 * it was dropped, `"origin"` where it was until the host answers.
 */
export type KanbanPendingMove = "origin" | "target";

/** Where a card may be dropped, as `canDrop` is asked about it. */
export interface KanbanDropTarget {
  bucket: string;
  /** The lane's value on the lanes board, `null` for its no-value lane and on the plain board. */
  lane: string | null;
}

/** One lane a host names (`kanbanLanes.lanes`). */
export interface KanbanLaneSpec {
  /** The lane field's value (a lookup's key). */
  value: string;
  label: string;
  color?: ColumnColor | undefined;
  /** `false`: no card from another lane may be dropped in this lane (default `true`). */
  droppable?: boolean | undefined;
}

/**
 * What is folded on the lanes board (`kanbanLanes.folded`): bucket ids, and the current lane
 * field's lane values (`""` for the no-value lane). An id the board does not draw is ignored.
 */
export interface KanbanFolded {
  lanes?: readonly string[] | undefined;
  columns?: readonly string[] | undefined;
}

/**
 * The lanes of the web kanban as a host sets them (`<UdcDataView kanbanLanes={…}>`): data, not
 * functions — `kanban_options.lanes` is the YAML side. React Native ignores it.
 */
export interface KanbanLanesProp {
  /**
   * The lane field, controlled: a field name, or `null` for no lanes (the plain kanban). Leave
   * it out (`undefined`) and the kanban keeps the choice itself, starting at `lanes.field`.
   */
  field?: string | null | undefined;
  /** The lane field changed (the "Lanes:" select). */
  onFieldChange?: ((field: string | null) => void) | undefined;
  /** Exactly these lanes, in this order (cards with another value go to the no-value lane). */
  lanes?: ReadonlyArray<KanbanLaneSpec> | undefined;
  /** The no-value lane's label (else `lanes.empty_label`, else the i18n default). */
  emptyLabel?: string | undefined;
  /**
   * A lane with no card is not drawn (else `lanes.hide_empty`): `true` every such lane;
   * `"no-value"` (M3) only the no-value lane, the empty lanes of real values staying as drop
   * targets. A lane left out is not brought back while a card is dragged.
   */
  hideEmpty?: boolean | "no-value" | undefined;
  /**
   * K4: the text of the corner over the lane heads (`kanban-lanes-corner`, its text
   * `[data-part="corner-label"]`), drawn instead of the lane field's name; `""` draws no text.
   * Leave it out for the field's name.
   */
  cornerLabel?: string | undefined;
  /**
   * O6: the board in a container narrower than 640px (else `lanes.narrow`, else `"picker"`).
   * `"picker"` — one lane at a time, picked above its columns (`data-layout="phone"`); `"grid"` —
   * the wide board's grid of lanes and columns, scrolling sideways and down inside the scroll
   * box, the column heads on top and the lane heads at the left, folds and "+ Add bucket" kept.
   */
  lanesNarrow?: "grid" | "picker" | undefined;
  /**
   * The folded lanes and columns, controlled: given, the kanban stores nothing and draws exactly
   * this. Leave it out and the kanban keeps them per board and lane field through `UdcStorage`
   * (`udc:kanban:lanes:<collection>:<boardId>`).
   */
  folded?: KanbanFolded | undefined;
  /** A lane or a column was folded or unfolded: the whole new state (controlled or not). */
  onFoldedChange?: ((next: { lanes: string[]; columns: string[] }) => void) | undefined;
}

/**
 * The folded columns of the web kanban as a host sets them (`<UdcDataView kanbanColumns={…}>`),
 * on the plain board and the lanes board alike (K1): data, not functions. Folding is on where
 * `kanban_options.board.buckets_foldable` says (`bucketsFoldable`). React Native ignores it.
 */
export interface KanbanColumnsProp {
  /**
   * The folded columns (bucket ids), controlled: given, the kanban draws exactly these and
   * stores none. It goes before `kanbanLanes.folded.columns`; leave both out and the kanban
   * keeps them per board through `UdcStorage` (`udc:kanban:lanes:<collection>:<boardId>`, the
   * lanes board's key: one state for both boards). An id the board does not draw is ignored.
   */
  folded?: readonly string[] | undefined;
  /** A column was folded or unfolded, on either board: the new folded columns (controlled or not). */
  onFoldedChange?: ((columns: string[]) => void) | undefined;
}

/**
 * What a host hands the kanban renderer (`<UdcDataView kanban={…}>`): functions, and the one
 * option that only means something next to them (`pendingMove`, which shapes how `beforeMove` is
 * waited on). Everything else declarative stays in `kanban_options`. The kanban reads the latest
 * value on each call, so a host need not memoise it.
 */
export interface KanbanHostOptions {
  /**
   * Asked once per card drop (a reorder inside a column included; on React Native also "Move
   * to…"), before anything is written. Quick-add, a column's reorder, rename and delete are not
   * asked about. While the answer is pending the card is drawn as `pendingMove` says (by default
   * where it was dropped); a rejection is shown as a failed move.
   */
  beforeMove?: ((move: KanbanMove) => KanbanMoveAnswer | Promise<KanbanMoveAnswer>) | undefined;
  /**
   * J11. Where the card is drawn while `beforeMove` is pending, for a drop, a keyboard move and
   * "Move to…" alike: `"target"` (the default) where it was dropped; `"origin"` in its old place
   * until `beforeMove` answers — a patch or `"handled"` then moves it there (and marks it
   * `data-landed`), `false` leaves the board as it was. No effect without `beforeMove`.
   */
  pendingMove?: KanbanPendingMove | undefined;
  /**
   * Asked when a drag starts, once per bucket, for the dragged card: `false` makes that column
   * refuse the drop (drawn dimmed, not a target, `data-drop-refused`); `"warn"` (J12) takes the
   * drop and marks the column `data-drop-warning` for the whole drag; `true` takes it. The card's
   * own bucket is always allowed (a reorder), and is not asked about. Without it every column
   * takes every card.
   */
  canDrop?: ((row: Row, target: KanbanDropTarget) => KanbanDropAnswer) | undefined;
  /**
   * A click on a card (Enter on the web, a tap or "Details" on React Native) calls it instead of
   * opening the kanban's own read-only card detail.
   */
  onCardOpen?: ((row: Row) => void) | undefined;
  /**
   * Web only. Draws what is inside a card in place of the kanban's own body (title, body line,
   * tags, due date, assignees, footer): in its column, under the pointer while it is dragged
   * and on the lanes board. The card around it stays the kanban's — its frame and priority
   * border, drag, the keyboard move, the focus ring, a click or Enter opening it. `undefined`
   * draws the kanban's own body for that card (so a host may take over some cards only); `null`
   * draws an empty card. A render function, called as the card draws: a host that needs hooks
   * returns a component of its own (`(row) => <MyCard row={row} />`). A control inside that must
   * not open the card stops the click's propagation. `ctx.menu` is the card menu's trigger
   * (`cardMenu`): rendered here, it stands where the host puts it instead of the card's corner.
   */
  renderCardBody?: ((row: Row, ctx: KanbanCardBodyContext) => ReactNode) | undefined;
  /**
   * M1, web only. The CONTENT of a card's menu, on the plain board and the lanes board: the host's
   * `DropdownMenuItem`s, `DropdownMenuSub`s and `DropdownMenuRadioGroup`s — the UI kit's parts
   * (`useUiKit()`, or `@jsudc/react/ui` with the default kit). The kanban keeps the rest: the
   * trigger (`data-testid="kanban-card-menu"`, `data-part="card-menu-trigger"`, shown while the
   * card is hovered or holds the focus, always under `(hover: none)`), the menu's root, the focus
   * (Tab from the card reaches the trigger; closing gives the focus back to it) and the drag (a
   * press on the trigger or in the menu never drags or opens the card). The built-in
   * "Move to…" item, where the board has one (the lanes board, not read-only), comes after these
   * items behind a separator (`cardMenuMoveTo`). `null` / `undefined` / `false`: no host items
   * for that card; a card with neither these nor the built-in item draws no trigger. Called as
   * the card draws, not while it is dragged. React Native ignores it.
   */
  cardMenu?: ((row: Row, ctx: KanbanCardMenuContext) => ReactNode) | undefined;
  /**
   * M1. `false` drops the built-in "Move to…" item from the card menu (a host's own item calls
   * `ctx.moveTo`). The lanes board's `M` shortcut stays. Default `true`.
   */
  cardMenuMoveTo?: boolean | undefined;
  /** M1. The card menu trigger's icon; default the horizontal dots. */
  cardMenuIcon?: ReactNode | undefined;
  /**
   * P14, web only. A class on the card menu's content (the panel, beside its fixed hook class
   * `udc-kanban-card-menu`). The panel is portalled to `<body>`, so a token set on the board or on
   * any ancestor of the trigger does not reach it; scope the menu tokens to the card menu here —
   * e.g. `.crm-card-menu { --udc-menu-min-width: 8rem; --udc-menu-radius: 8px; }` — and every
   * other menu of the page keeps its own. React Native ignores it.
   */
  cardMenuClassName?: string | undefined;
  /**
   * K2. Asked as a column's head draws, with the bucket's row as the board has it: an action
   * answered `false` is off for that bucket — its column-menu item is drawn disabled, and
   * `rename: false` also takes the double click on the name, `move: false` the head's drag (on
   * React Native its long-press). A missing key, or no function, keeps the board's rules. It
   * only switches off: an action `kanban_options` or read-only does not allow stays out.
   */
  bucketActions?: ((bucket: Row) => KanbanBucketActions) | undefined;
}

/** `bucketActions`' answer for one bucket: `false` switches that action off. */
export interface KanbanBucketActions {
  rename?: boolean | undefined;
  move?: boolean | undefined;
  delete?: boolean | undefined;
}

/** What the host allows for one bucket, every key answered (`true` unless it said `false`). */
export interface BucketActionsAllowed {
  rename: boolean;
  move: boolean;
  delete: boolean;
}

/** Every action allowed: no `bucketActions`, or a column drawn without asking. */
export const ALL_BUCKET_ACTIONS: BucketActionsAllowed = Object.freeze({
  rename: true,
  move: true,
  delete: true,
});

/** The host's `bucketActions` for one bucket, each key resolved (only `false` switches off). */
export function bucketActionsOf(
  host: KanbanHostOptions | undefined,
  bucket: Row,
): BucketActionsAllowed {
  const ask = host?.bucketActions;
  if (!ask) return ALL_BUCKET_ACTIONS;
  const a = ask(bucket) ?? {};
  return { rename: a.rename !== false, move: a.move !== false, delete: a.delete !== false };
}

/** What `renderCardBody` is handed besides the row. */
export interface KanbanCardBodyContext {
  /** The board's `kanban_options`, parsed. */
  opts: KanbanOptions;
  /** The collection's schema. */
  schema: SchemaDoc;
  /**
   * M1. The card menu's trigger (`cardMenu`), to be placed in the body (say, at the end of the
   * first row): once rendered there, the kanban draws none in the card's corner. `null` when the
   * card has no menu, and on the card drawn under the pointer while it is dragged.
   */
  menu: ReactNode;
}

/** What `cardMenu` is handed besides the row (M1). */
export interface KanbanCardMenuContext {
  /** The board's `kanban_options`, parsed. */
  opts: KanbanOptions;
  /** The collection's schema. */
  schema: SchemaDoc;
  /** Which board draws the card. */
  board: "plain" | "lanes";
  /** The bucket (column) id the card is in. */
  bucketId: string;
  /** The lane's value of this copy of the card (the lanes board); `null` for the no-value lane and on the plain board. */
  lane: string | null;
  /** The board is read-only. */
  readOnly: boolean;
  /**
   * Opens the board's built-in "Move to…" dialog for this card, where there is one (the lanes
   * board, not read-only); `undefined` elsewhere.
   */
  moveTo?: (() => void) | undefined;
}

/** What the kanban does after asking: send a patch, or send nothing (`cancel`, `handled`). */
export type KanbanMoveOutcome = { send: Record<string, unknown> } | { skip: "cancel" | "handled" };

/**
 * Ask the host about a move: without `beforeMove` the kanban's own patch is sent. An answer
 * that is neither a patch, `false` nor `"handled"` rejects.
 */
export async function askBeforeMove(
  host: KanbanHostOptions | undefined,
  move: KanbanMove,
): Promise<KanbanMoveOutcome> {
  const ask = host?.beforeMove;
  if (!ask) return { send: move.patch };
  const answer = await ask(move);
  if (answer === false) return { skip: "cancel" };
  if (answer === "handled") return { skip: "handled" };
  if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) {
    return { send: answer };
  }
  throw new Error(
    `kanban.beforeMove answered ${JSON.stringify(answer) ?? String(answer)}: a patch, false or "handled" was expected`,
  );
}

/** What `canDrop` answered for a drag: the buckets (or cells) refused and those warned about. */
export interface KanbanDrops {
  refused: ReadonlySet<string>;
  warned: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();

/** No `canDrop`, or no drag: every bucket takes the card, none is warned about. */
export const NO_DROPS: KanbanDrops = Object.freeze({ refused: NONE, warned: NONE });

/** `canDrop`'s answer read as the kanban reads it: only `false` refuses, `"warn"` is allowed. */
export function dropState(answer: KanbanDropAnswer): "ok" | "warn" | "refused" {
  if (answer === "warn") return "warn";
  return answer ? "ok" : "refused";
}

/**
 * The buckets a dragged card may not be dropped in, and those it may with a warning: each asked
 * of `canDrop` once, the card's own bucket never. Both empty without `canDrop`.
 */
export function dropBuckets(
  host: KanbanHostOptions | undefined,
  row: Row,
  ownBucket: string | null,
  bucketIds: readonly string[],
): KanbanDrops {
  const can = host?.canDrop;
  if (!can) return NO_DROPS;
  const refused = new Set<string>();
  const warned = new Set<string>();
  for (const bucket of bucketIds) {
    if (bucket === ownBucket) continue;
    const state = dropState(can(row, { bucket, lane: null }));
    if (state === "refused") refused.add(bucket);
    else if (state === "warn") warned.add(bucket);
  }
  return { refused, warned };
}

/**
 * The buckets a dragged card may not be dropped in: each asked of `canDrop` once, the card's own
 * bucket never. Empty without `canDrop`. A `"warn"` answer is allowed.
 */
export function refusedBuckets(
  host: KanbanHostOptions | undefined,
  row: Row,
  ownBucket: string | null,
  bucketIds: readonly string[],
): ReadonlySet<string> {
  return dropBuckets(host, row, ownBucket, bucketIds).refused;
}

/** The kanban's way to reach its host: stable across renders, each call reads the latest prop. */
export interface KanbanHost {
  beforeMove: (move: KanbanMove) => Promise<KanbanMoveOutcome>;
  refused: (
    row: Row,
    ownBucket: string | null,
    bucketIds: readonly string[],
  ) => ReadonlySet<string>;
  /** `refused` and the buckets `canDrop` answered `"warn"` for, from one question per bucket. */
  drops: (row: Row, ownBucket: string | null, bucketIds: readonly string[]) => KanbanDrops;
  /** J11: where a pending move is drawn now — `"target"` without `beforeMove`. */
  pendingMove: () => KanbanPendingMove;
  /** Hands the card to the host's `onCardOpen`; `false` when there is none (open the own detail). */
  openCard: (row: Row) => boolean;
  /** The host's `canDrop` as it is now; `true` without one. */
  canDrop: (row: Row, target: KanbanDropTarget) => KanbanDropAnswer;
  /** The host's `bucketActions` for this bucket's row, as it is now; all `true` without one. */
  bucketActions: (bucket: Row) => BucketActionsAllowed;
}

/**
 * The kanban's host functions, stable across renders: they read the `kanban` prop of the latest
 * render, so an inline object of the host's is called as it is now.
 */
export function useKanbanHost(host: KanbanHostOptions | undefined): KanbanHost {
  const latest = useRef(host);
  latest.current = host;
  return useMemo(
    () => ({
      beforeMove: (move) => askBeforeMove(latest.current, move),
      refused: (row, ownBucket, bucketIds) =>
        refusedBuckets(latest.current, row, ownBucket, bucketIds),
      drops: (row, ownBucket, bucketIds) => dropBuckets(latest.current, row, ownBucket, bucketIds),
      pendingMove: () =>
        latest.current?.beforeMove && latest.current.pendingMove === "origin" ? "origin" : "target",
      openCard: (row) => {
        const open = latest.current?.onCardOpen;
        if (!open) return false;
        open(row);
        return true;
      },
      canDrop: (row, target) => latest.current?.canDrop?.(row, target) ?? true,
      bucketActions: (bucket) => bucketActionsOf(latest.current, bucket),
    }),
    [],
  );
}
