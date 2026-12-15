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
  /** A lane with no card is not drawn (else `lanes.hide_empty`). */
  hideEmpty?: boolean | undefined;
  /**
   * K4: the text of the corner over the lane heads (`kanban-lanes-corner`, its text
   * `[data-part="corner-label"]`), drawn instead of the lane field's name; `""` draws no text.
   * Leave it out for the field's name.
   */
  cornerLabel?: string | undefined;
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
 * What a host hands the kanban renderer (`<UdcDataView kanban={…}>`). Functions only. The kanban
 * reads the latest value on each call, so a host need not memoise it.
 */
export interface KanbanHostOptions {
  /**
   * Asked once per card drop (a reorder inside a column included; on React Native also "Move
   * to…"), before anything is written. Quick-add, a column's reorder, rename and delete are not
   * asked about. While the answer is pending the card stays drawn where it was dropped; a
   * rejection is shown as a failed move.
   */
  beforeMove?: ((move: KanbanMove) => KanbanMoveAnswer | Promise<KanbanMoveAnswer>) | undefined;
  /**
   * Asked when a drag starts, once per bucket, for the dragged card: `false` makes that column
   * refuse the drop (drawn dimmed, not a target). The card's own bucket is always allowed (a
   * reorder), and is not asked about. Without it every column takes every card.
   */
  canDrop?: ((row: Row, target: KanbanDropTarget) => boolean) | undefined;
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
   * not open the card stops the click's propagation.
   */
  renderCardBody?: ((row: Row, ctx: KanbanCardBodyContext) => ReactNode) | undefined;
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

/**
 * The buckets a dragged card may not be dropped in: each asked of `canDrop` once, the card's own
 * bucket never. Empty without `canDrop`.
 */
export function refusedBuckets(
  host: KanbanHostOptions | undefined,
  row: Row,
  ownBucket: string | null,
  bucketIds: readonly string[],
): ReadonlySet<string> {
  const can = host?.canDrop;
  if (!can) return NONE;
  const out = new Set<string>();
  for (const bucket of bucketIds) {
    if (bucket !== ownBucket && !can(row, { bucket, lane: null })) out.add(bucket);
  }
  return out;
}

const NONE: ReadonlySet<string> = new Set();

/** The kanban's way to reach its host: stable across renders, each call reads the latest prop. */
export interface KanbanHost {
  beforeMove: (move: KanbanMove) => Promise<KanbanMoveOutcome>;
  refused: (
    row: Row,
    ownBucket: string | null,
    bucketIds: readonly string[],
  ) => ReadonlySet<string>;
  /** Hands the card to the host's `onCardOpen`; `false` when there is none (open the own detail). */
  openCard: (row: Row) => boolean;
  /** The host's `canDrop` as it is now; `true` without one. */
  canDrop: (row: Row, target: KanbanDropTarget) => boolean;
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
