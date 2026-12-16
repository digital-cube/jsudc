import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type AddTicketVisibility,
  addTicketVisibility,
  type KanbanOptions,
  type Row,
  type SchemaDoc,
} from "@jsudc/core";
import {
  ArrowLeft,
  ArrowRight,
  ChevronsLeftRight,
  ChevronsRightLeft,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useState,
} from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { ColumnFoldButton } from "./FoldButton.js";
import { ALL_BUCKET_ACTIONS, type BucketActionsAllowed } from "./host.js";
import { KanbanCard, PendingCard, TONE_DOT } from "./KanbanCard.js";
import type { Landed } from "./landed.js";
import type { AddWhere, Bucket } from "./model.js";
import { bucketGrow, bucketWidth, FOLDED_WIDTH } from "./widths.js";

export const bucketDndId = (id: string) => `bucket:${id}`;
/** The id of a column's card list (dnd-kit's sortable container). */
export const cardsContainerId = (id: string) => `cards:${id}`;

/** The CSS variable the board sets to its tallest column header (`name_overflow: wrap`). */
const HEAD_HEIGHT_VAR = "--udc-kanban-head-h";

/**
 * A column header's height: one fixed line (`h-11`) by default; with `name_overflow: wrap` at
 * least that, growing with a two-line name to the board's tallest header (`useEqualHeadHeights`).
 */
export function headHeight(opts: KanbanOptions): { className: string; style?: CSSProperties } {
  return opts.buckets.name_overflow === "wrap"
    ? {
        className: "udc:min-h-11 udc:py-1.5",
        style: { minHeight: `var(${HEAD_HEIGHT_VAR}, 2.75rem)` },
      }
    : { className: "udc:h-11" };
}

/**
 * Every column header under `ref` as tall as the tallest one (`name_overflow: wrap`), so the
 * columns' cards start on one line however their names wrap: measures the headers' own heights
 * and sets `--udc-kanban-head-h` on `ref`. The lanes board's header row is a grid row that does
 * this by itself; its phone layout (a column per lane) needs it as the plain board does. Headers
 * that appear later are found by a MutationObserver; `key` re-runs it all when the board's
 * columns or its loading state change.
 */
export function useEqualHeadHeights(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  key: string,
): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` re-runs it for new headers.
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (!enabled) {
      root.style.removeProperty(HEAD_HEIGHT_VAR);
      return;
    }
    const measure = () => {
      const heads = root.querySelectorAll<HTMLElement>('[data-testid="kanban-column-header"]');
      // Their own heights first: without the variable each header is as tall as its name.
      root.style.removeProperty(HEAD_HEIGHT_VAR);
      let max = 0;
      for (const h of heads) max = Math.max(max, h.offsetHeight);
      if (max > 0) root.style.setProperty(HEAD_HEIGHT_VAR, `${max}px`);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    // Names wrap anew when a column's width or a name changes; the observer sees them grow or
    // shrink. Setting the same height again reports no change, so this settles.
    const ro = new ResizeObserver(measure);
    const seen = new WeakSet<Element>();
    /** Observe the names not observed yet; `true` when there was one. */
    const observeNew = () => {
      let found = false;
      for (const n of root.querySelectorAll('[data-testid="kanban-column-name"]')) {
        if (seen.has(n)) continue;
        seen.add(n);
        ro.observe(n);
        found = true;
      }
      return found;
    };
    observeNew();
    // Columns that appear later (the cards loaded after the skeleton, a column added, a name
    // back from renaming) are measured and observed too; other changes cost one query.
    const mo =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            if (observeNew()) measure();
          });
    mo?.observe(root, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo?.disconnect();
    };
  }, [ref, enabled, key]);
}

/** A folded column's width: the lanes board's folded track. */
export { FOLDED_WIDTH };

/** A name of two lines at most, then "…" (`name_overflow: wrap`). */
const TWO_LINES: CSSProperties = {
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: 2,
  overflow: "hidden",
};

export interface PendingAdd {
  key: number;
  bucketId: string;
  where: AddWhere;
  title: string;
  /** The lane key of the cell it was added in (the lanes board). */
  lane?: string;
}

export interface KanbanColumnProps {
  bucket: Bucket;
  /** Card ids in column order (during a drag, where the cards are drawn). */
  ids: readonly string[];
  rowById: ReadonlyMap<string, Row>;
  opts: KanbanOptions;
  schema: SchemaDoc;
  readOnly: boolean;
  /** K3: the cards that have just landed: theirs carries `data-landed`. */
  landed?: Landed | undefined;
  /** The host's `canDrop` refused the dragged card here: no drop target, drawn dimmed. */
  dropRefused?: boolean;
  /** J12: the host's `canDrop` answered `"warn"`: a target, marked `data-drop-warning`. */
  dropWarning?: boolean;
  /** The dragged card is over this column (`data-drop-target`). */
  dropTarget?: boolean;
  pending: readonly PendingAdd[];
  /**
   * Folded (K1, `board.buckets_foldable`): a narrow strip with the name and the count, no cards,
   * no quick-add, no menu; it takes no card (the board leaves it out of the drop targets).
   */
  folded?: boolean;
  /** Fold or unfold the column; none: no fold button (`buckets_foldable` off, the default). */
  onFold?: (() => void) | undefined;
  onOpen: (row: Row) => void;
  onQuickAdd: (where: AddWhere, title: string) => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  /** Move left / Move right in the column menu (`bucketMoves`); none: no reordering. */
  moves?: BucketMoves | undefined;
  /** What the host's `bucketActions` allows for this bucket (all, without one). */
  actions?: BucketActionsAllowed | undefined;
}

/** Enter commits, Escape cancels; a blank value commits nothing. */
function useTextEntry(commit: (text: string) => void, close: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const text = e.currentTarget.value.trim();
      if (text) commit(text);
      e.currentTarget.value = "";
    }
  };
}

/**
 * The "+ Add ticket" row and its inline form, in their container (`className`). Under
 * `visibility: "hover"` the container is marked (`data-add-visibility="hover"`,
 * `udc-add-reveal`) and is drawn only while the pointer or the focus is in its column or cell
 * (`udc-add-reveal-host`), always on touch; it keeps its space (opacity only) and stays in the
 * tab order. Under `always` the DOM is the 0.14.0 one.
 */
export function QuickAdd({
  where,
  onAdd,
  className,
  visibility = "always",
}: {
  where: AddWhere;
  onAdd: (title: string) => void;
  className?: string | undefined;
  visibility?: AddTicketVisibility | undefined;
}) {
  const { Input } = useUiKit();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const onKeyDown = useTextEntry(onAdd, () => setOpen(false));
  const hover = visibility === "hover";
  return (
    <div
      className={cn(className, hover && "udc-add-reveal")}
      data-add-visibility={hover ? "hover" : undefined}
      data-open={hover && open ? "" : undefined}
    >
      {open ? (
        <Input
          autoFocus
          data-testid={`kanban-add-input-${where}`}
          placeholder={t("APP", "KANBAN_ADD_PLACEHOLDER")}
          onKeyDown={onKeyDown}
          onBlur={(e) => {
            if (!e.currentTarget.value.trim()) setOpen(false);
          }}
        />
      ) : (
        <button
          type="button"
          data-testid={`kanban-add-${where}`}
          onClick={() => setOpen(true)}
          className="udc:flex udc:h-8 udc:w-full udc:items-center udc:gap-1.5 udc:rounded-md udc:px-2 udc:text-xs udc:font-medium udc:text-muted-foreground udc:outline-none udc:hover:bg-hover udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-ring"
        >
          <Plus className="udc:size-3.5" />
          {t("APP", "KANBAN_ADD_TICKET")}
        </button>
      )}
    </div>
  );
}

export function KanbanColumn(props: KanbanColumnProps) {
  const { Button } = useUiKit();
  const { bucket, ids, rowById, opts, schema, readOnly } = props;
  const { t, intlLocale } = useI18n();
  const [visible, setVisible] = useState(opts.buckets.max_visible_tickets);
  const actions = props.actions ?? ALL_BUCKET_ACTIONS;
  // The head drags the column; `bucketActions().move === false` holds this one still.
  const sortable = Boolean(opts.board.buckets_sortable) && !readOnly && actions.move;
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: bucketDndId(bucket.id),
    data: { type: "bucket", bucketId: bucket.id },
    // Always a drop target for cards; draggable only when the board allows it.
    disabled: { draggable: !sortable, droppable: false },
  });
  const shown = ids.slice(0, visible);
  const hidden = ids.length - shown.length;
  const top = props.pending.filter((p) => p.where === "top");
  const bottom = props.pending.filter((p) => p.where === "bottom");
  const folded = Boolean(props.folded);
  const showAdd = opts.buckets.show_add_ticket_button && !readOnly && !folded;
  const addVisibility = addTicketVisibility(opts.buckets, false);
  const head = headHeight(opts);
  // L1: `--udc-kanban-bucket-width` (and `-grow`) decide, the options are the fallback; a
  // folded column keeps its narrow width whatever they say.
  const width = folded ? FOLDED_WIDTH : bucketWidth(opts.buckets);

  return (
    <section
      ref={setNodeRef}
      data-testid="kanban-column"
      data-bucket-id={bucket.id}
      data-bucket-name={bucket.label}
      data-count={ids.length}
      data-drop-refused={props.dropRefused || undefined}
      data-drop-warning={props.dropWarning ? "" : undefined}
      data-drop-target={props.dropTarget || undefined}
      data-folded={folded || undefined}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        width,
        minWidth: width,
        flexGrow: folded ? 0 : bucketGrow,
      }}
      className={cn(
        "udc-kanban-column",
        showAdd && addVisibility === "hover" && "udc-add-reveal-host",
        "udc:flex udc:max-h-full udc:shrink-0 udc:flex-col udc:rounded-xl udc:border udc:border-border/80 udc:bg-muted/45 udc:dark:bg-muted/30",
        folded && "udc:bg-muted/70 udc:dark:bg-muted/50",
        isDragging && "udc:opacity-50",
        props.dropRefused && "udc:opacity-45 udc:saturate-50",
        props.dropWarning && "udc:border-sem-warning/70",
        props.dropWarning &&
          props.dropTarget &&
          "udc:bg-sem-warning-bg udc:ring-2 udc:ring-sem-warning udc:ring-inset udc:dark:bg-sem-warning-bg",
      )}
    >
      <header
        ref={setActivatorNodeRef}
        {...(sortable ? { ...attributes, ...listeners } : {})}
        data-testid="kanban-column-header"
        style={head.style}
        className={cn(
          "udc:flex udc:shrink-0 udc:items-center udc:gap-2 udc:rounded-t-xl udc:pr-1.5 udc:pl-3 udc:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
          props.onFold && "udc-lanes-reveal-host",
          folded && "udc:gap-1.5 udc:pl-2.5",
          head.className,
          sortable && "udc:cursor-grab udc:active:cursor-grabbing",
        )}
      >
        <BucketHeadParts
          bucket={bucket}
          count={ids.length}
          opts={opts}
          readOnly={readOnly}
          onRename={props.onRename}
          onDelete={props.onDelete}
          moves={props.moves}
          onFold={props.onFold}
          actions={actions}
          folded={folded}
        >
          {props.onFold ? (
            <ColumnFoldButton name={bucket.label} folded={folded} onToggle={props.onFold} />
          ) : null}
        </BucketHeadParts>
      </header>

      {folded ? <FoldedStrip name={bucket.label} /> : null}

      {showAdd ? (
        <QuickAdd
          where="top"
          className="udc:px-2 udc:pb-1"
          visibility={addVisibility}
          onAdd={(title) => props.onQuickAdd("top", title)}
        />
      ) : null}

      {folded ? null : (
        <SortableContext
          id={cardsContainerId(bucket.id)}
          items={shown as string[]}
          strategy={verticalListSortingStrategy}
        >
          <div
            data-testid="kanban-column-cards"
            className="udc-scroll-thin udc:flex udc:min-h-16 udc:flex-1 udc:flex-col udc:gap-2 udc:overflow-y-auto udc:px-2 udc:pt-0.5 udc:pb-2"
          >
            {top.map((p) => (
              <PendingCard key={p.key} title={p.title} />
            ))}
            {shown.map((id) => {
              const row = rowById.get(id);
              return row ? (
                <KanbanCard
                  key={id}
                  row={row}
                  bucketId={bucket.id}
                  opts={opts}
                  schema={schema}
                  readOnly={readOnly}
                  landed={props.landed?.has(id) ?? false}
                  onOpen={props.onOpen}
                />
              ) : null;
            })}
            {hidden > 0 ? (
              <Button
                size="sm"
                variant="ghost"
                data-testid="kanban-show-more"
                onClick={() => setVisible((v) => v + opts.buckets.max_visible_tickets)}
              >
                {t("APP", "KANBAN_SHOW_MORE", {
                  n: new Intl.NumberFormat(intlLocale).format(hidden),
                })}
              </Button>
            ) : null}
            {ids.length === 0 && props.pending.length === 0 ? (
              <div className="udc:grid udc:h-16 udc:place-items-center udc:rounded-lg udc:border udc:border-dashed udc:border-border udc:text-xs udc:text-muted-foreground/80">
                {t("APP", "KANBAN_EMPTY_COLUMN")}
              </div>
            ) : null}
            {bottom.map((p) => (
              <PendingCard key={p.key} title={p.title} />
            ))}
          </div>
        </SortableContext>
      )}

      {showAdd ? (
        <QuickAdd
          where="bottom"
          className="udc:border-t udc:border-border/60 udc:px-2 udc:py-1.5"
          visibility={addVisibility}
          onAdd={(title) => props.onQuickAdd("bottom", title)}
        />
      ) : null}
    </section>
  );
}

/**
 * What a folded column of the plain board shows under its head: its whole name, written down
 * the strip (the head's may be cut). Its count is in the head.
 */
function FoldedStrip({ name }: { name: string }) {
  return (
    <div
      aria-hidden
      data-testid="kanban-column-folded"
      className="udc:flex udc:min-h-40 udc:flex-1 udc:justify-center udc:overflow-hidden udc:px-2 udc:pt-1 udc:pb-3"
    >
      <span
        className="udc:max-h-80 udc:truncate udc:text-[13px] udc:font-medium udc:text-muted-foreground udc:[writing-mode:vertical-rl]"
        title={name}
      >
        {name}
      </span>
    </div>
  );
}

/** The `+ Add bucket` slot after the last column. */
export function AddBucketSlot({ onAdd }: { onAdd: (name: string) => void }) {
  const { Input } = useUiKit();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const onKeyDown = useTextEntry(
    (name) => {
      onAdd(name);
      setOpen(false);
    },
    () => setOpen(false),
  );
  return (
    <div className="udc:w-64 udc:shrink-0">
      {open ? (
        <Input
          autoFocus
          data-testid="kanban-add-bucket-input"
          placeholder={t("APP", "KANBAN_ADD_BUCKET_PLACEHOLDER")}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        />
      ) : (
        <button
          type="button"
          data-testid="kanban-add-bucket"
          onClick={() => setOpen(true)}
          className="udc:flex udc:h-11 udc:w-full udc:items-center udc:gap-1.5 udc:rounded-xl udc:border udc:border-dashed udc:border-border-strong/70 udc:px-3 udc:text-[13px] udc:font-medium udc:text-muted-foreground udc:outline-none udc:hover:bg-hover udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-ring"
        >
          <Plus className="udc:size-4" />
          {t("APP", "KANBAN_ADD_BUCKET")}
        </button>
      )}
    </div>
  );
}

/**
 * The column menu's Move left / Move right (K2): given when the board's columns may be reordered
 * (`buckets_sortable`, not read-only); a side is missing at the board's edge (drawn disabled).
 */
export interface BucketMoves {
  onLeft?: (() => void) | undefined;
  onRight?: (() => void) | undefined;
}

/**
 * The menu's moves of the column at `index` of `ids` (the board's order): `onMove(id, toIndex)`
 * with the neighbour's index — the board's `moveBucket`, which writes what a head drag writes.
 * `undefined` when the columns may not be reordered.
 */
export function bucketMoves(
  sortable: boolean,
  ids: readonly string[],
  index: number,
  onMove: (id: string, toIndex: number) => void,
): BucketMoves | undefined {
  if (!sortable) return undefined;
  const id = ids[index];
  if (id === undefined) return undefined;
  return {
    ...(index > 0 ? { onLeft: () => onMove(id, index - 1) } : {}),
    ...(index < ids.length - 1 ? { onRight: () => onMove(id, index + 1) } : {}),
  };
}

/**
 * A column header's content: the colour dot, the name (a double click renames), the count and
 * the column menu. The plain column and the lanes board's column head draw it.
 *
 * The menu (K2), in this order: Rename (`buckets_editable`), Move left / Move right
 * (`buckets_sortable`, `moves`), Collapse column (`onFold`: the board's columns fold), a
 * separator, Delete column (`buckets_editable`). What the board's options leave out is not
 * drawn; what the host's `bucketActions` switches off (`actions`) is drawn disabled, so the menu
 * keeps its shape. No item, no menu button; a folded column has no menu (its button opens it).
 */
export function BucketHeadParts({
  bucket,
  count,
  opts,
  readOnly,
  onRename,
  onDelete,
  moves,
  onFold,
  actions = ALL_BUCKET_ACTIONS,
  nameId,
  folded = false,
  children,
}: {
  bucket: Bucket;
  /** The column's cards: the count, and delete is allowed only at 0. */
  count: number;
  opts: KanbanOptions;
  readOnly: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
  /** Move left / Move right in the menu; none: the columns may not be reordered. */
  moves?: BucketMoves | undefined;
  /** Collapse column in the menu (the head's fold button's action); none: no folding. */
  onFold?: (() => void) | undefined;
  /** What the host's `bucketActions` allows for this bucket. */
  actions?: BucketActionsAllowed | undefined;
  /** The name's element id (the lanes board labels its cells by it). */
  nameId?: string | undefined;
  /** A folded column (either board): no menu. */
  folded?: boolean;
  /** Drawn last (the column's fold button). */
  children?: ReactNode;
}) {
  const {
    Button,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    Input,
  } = useUiKit();
  const { t, intlLocale } = useI18n();
  const [renaming, setRenaming] = useState(false);
  const wrap = opts.buckets.name_overflow === "wrap";
  const plain = opts.buckets.count_style === "plain";
  // Rename and Delete.
  const editable = opts.board.buckets_editable !== false && !readOnly;
  const canRename = editable && actions.rename;
  const deleteReason =
    count > 0
      ? t("APP", "KANBAN_DELETE_NOT_EMPTY")
      : actions.delete
        ? undefined
        : t("APP", "KANBAN_DELETE_NOT_ALLOWED");
  // Rename is drawn wherever Delete is, so the separator always has items on both sides.
  const menu = (editable || moves !== undefined || onFold !== undefined) && !folded;
  const onRenameKey = useTextEntry(
    (name) => {
      setRenaming(false);
      if (name !== bucket.label) onRename(name);
    },
    () => setRenaming(false),
  );
  return (
    <>
      {/* K4: `buckets.show_color_dot`; `data-part` is the stable hook, not the class names. */}
      {opts.buckets.show_color_dot !== false ? (
        <span
          aria-hidden
          data-part="column-dot"
          className={cn(
            "udc:size-2.5 udc:shrink-0 udc:rounded-full",
            TONE_DOT[bucket.color ?? "default"],
          )}
        />
      ) : null}
      {renaming ? (
        <Input
          autoFocus
          data-testid="kanban-rename-input"
          defaultValue={bucket.label}
          className="udc:h-7"
          onKeyDown={onRenameKey}
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={() => setRenaming(false)}
        />
      ) : (
        <h3
          id={nameId}
          data-testid="kanban-column-name"
          data-overflow={wrap ? "wrap" : "ellipsis"}
          className={cn(
            "udc:min-w-0 udc:text-[13px] udc:font-semibold udc:tracking-tight",
            wrap ? "udc:leading-[1.125rem] udc:break-words" : "udc:truncate",
          )}
          style={wrap ? TWO_LINES : undefined}
          title={bucket.label}
          onDoubleClick={canRename ? () => setRenaming(true) : undefined}
        >
          {bucket.label}
        </h3>
      )}
      {opts.buckets.show_count && !renaming ? (
        <span
          data-testid="kanban-column-count"
          data-count-style={plain ? "plain" : "pill"}
          className={
            plain
              ? "udc:shrink-0 udc:text-[13px] udc:font-normal udc:text-muted-foreground udc:tabular-nums"
              : "udc:rounded-full udc:bg-surface udc:px-1.5 udc:text-[11px] udc:font-medium udc:text-muted-foreground udc:tabular-nums udc:ring-1 udc:ring-border"
          }
        >
          {new Intl.NumberFormat(intlLocale).format(count)}
        </span>
      ) : null}
      <span className="udc:flex-1" />
      {menu ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="kanban-column-menu"
              aria-label={t("APP", "KANBAN_BUCKET_MENU", { name: bucket.label })}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="udc:size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {editable ? (
              <DropdownMenuItem
                data-testid="kanban-rename"
                disabled={!actions.rename}
                onSelect={() => setRenaming(true)}
              >
                <Pencil />
                {t("APP", "KANBAN_RENAME")}
              </DropdownMenuItem>
            ) : null}
            {moves ? (
              <>
                <DropdownMenuItem
                  data-testid="kanban-move-left"
                  disabled={!actions.move || !moves.onLeft}
                  onSelect={moves.onLeft}
                >
                  <ArrowLeft />
                  {t("APP", "KANBAN_MOVE_LEFT")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-testid="kanban-move-right"
                  disabled={!actions.move || !moves.onRight}
                  onSelect={moves.onRight}
                >
                  <ArrowRight />
                  {t("APP", "KANBAN_MOVE_RIGHT")}
                </DropdownMenuItem>
              </>
            ) : null}
            {onFold ? (
              <DropdownMenuItem data-testid="kanban-menu-fold" onSelect={onFold}>
                {folded ? <ChevronsLeftRight /> : <ChevronsRightLeft />}
                {t("APP", folded ? "KANBAN_EXPAND_COLUMN" : "KANBAN_COLLAPSE_COLUMN")}
              </DropdownMenuItem>
            ) : null}
            {editable ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  tone="danger"
                  data-testid="kanban-delete-bucket"
                  disabled={deleteReason !== undefined}
                  // A disabled item takes no pointer in the kit; this one keeps the hover, so
                  // its reason shows (a disabled item is never selected).
                  className={deleteReason ? "udc:data-[disabled]:pointer-events-auto" : undefined}
                  title={deleteReason}
                  onSelect={onDelete}
                >
                  <Trash2 />
                  {t("APP", "KANBAN_DELETE")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {children}
    </>
  );
}
