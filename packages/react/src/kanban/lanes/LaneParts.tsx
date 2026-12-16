import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { addTicketVisibility, type KanbanOptions, type Row, type SchemaDoc } from "@jsudc/core";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  MoreHorizontal,
  MoveRight,
} from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useState } from "react";
import { tableSection, useI18n } from "../../i18n/i18n.js";
import { humanize } from "../../lib/storage.js";
import { cn } from "../../lib/utils.js";
import { useUiKit } from "../../ui-kit/context.js";
import { ColumnFoldButton, FoldButton } from "../FoldButton.js";
import { ALL_BUCKET_ACTIONS, type BucketActionsAllowed } from "../host.js";
import { cardShellClass, KanbanCardBody, PendingCard, TONE_DOT } from "../KanbanCard.js";
import {
  BucketHeadParts,
  type BucketMoves,
  bucketDndId,
  headHeight,
  QuickAdd,
} from "../KanbanColumn.js";
import type { Landed } from "../landed.js";
import { type Bucket, priorityTone } from "../model.js";
import { cellKey, type KanbanLane } from "./model.js";

/** The dnd-kit id of a cell: its droppable, and its cards' sortable container. */
export const cellDndId = (key: string) => `cell:${key}`;

/** What the lanes board's sticky header row stands on: covers what scrolls under it. */
const SURFACE = "udc:bg-background";

/** L2: the lane-names column's paint (a host's glass), and its blur. */
export const LANE_HEAD_BG_VAR = "--udc-kanban-lane-head-bg";
export const LANE_HEAD_BACKDROP_VAR = "--udc-kanban-lane-head-backdrop";
const BACKDROP = `var(${LANE_HEAD_BACKDROP_VAR}, none)`;
/**
 * L2: the paint of the lane-names column (`data-part="lane-head-surface"`): opaque
 * `--background` by default; a host sets `--udc-kanban-lane-head-bg` (a translucent colour) and
 * `--udc-kanban-lane-head-backdrop` (`blur(12px) saturate(1.4)`) for frosted glass.
 */
export const LANE_HEAD_SURFACE_STYLE: CSSProperties = {
  background: `var(${LANE_HEAD_BG_VAR}, var(--background))`,
  backdropFilter: BACKDROP,
  WebkitBackdropFilter: BACKDROP,
};

/**
 * K4: where the lane heads and the corner stick. They stick at the board's left padding
 * (`left-4`, the grid's `px-4`), which is where they rest at scroll 0, so they stay put from the
 * first pixel of a sideways scroll instead of sliding 16 px first. They are transparent: what
 * covers the cards scrolling under them — and under the padding to their left and the gap to
 * the first column — is ONE surface behind them (L2, `data-part="lane-head-surface"`): the
 * board's `LaneHeadSurface` behind every lane head, the corner's own behind the corner. One
 * element, not a strip per side, so a host's `backdrop-filter` reads as one pane of glass (each
 * element blurs on its own; a child of a blurred element sees nothing behind its parent).
 */
const STICKY_LEFT = "udc:sticky udc:left-4 udc:z-10";

/**
 * L2: the surface behind every lane head, one element over all the lanes' rows of the board's
 * grid: from the scroller's left edge (the board's 16 px padding) to the first column (the
 * grid's 12 px `gap-x-3`), sticky at the left like the heads. A pointer there meets it, not a
 * card that has scrolled under it.
 */
export function LaneHeadSurface({ rows }: { rows: number }) {
  return (
    <div
      aria-hidden
      data-part="lane-head-surface"
      className="udc:sticky udc:left-0 udc:z-10"
      style={{
        ...LANE_HEAD_SURFACE_STYLE,
        gridColumn: 1,
        gridRow: `2 / span ${rows}`,
        marginLeft: "-1rem",
        width: "calc(100% + 1.75rem)",
      }}
    />
  );
}

/** One drawn copy of a card in a cell (a card with two lane values is drawn twice). */
export function LaneCard({
  row,
  copy,
  bucketId,
  lane,
  opts,
  schema,
  readOnly,
  hidePriority,
  landed,
  onOpen,
  onMoveTo,
}: {
  row: Row;
  /** The copy's dnd id (`<cardId>@<lane>`). */
  copy: string;
  bucketId: string;
  lane: string;
  opts: KanbanOptions;
  schema: SchemaDoc;
  readOnly: boolean;
  hidePriority: boolean;
  /** K3: this copy has just landed here (`data-landed`). */
  landed?: boolean | undefined;
  onOpen: (row: Row) => void;
  /** "Move to…" (the card's menu, `M`); none on a read-only board. */
  onMoveTo?: (() => void) | undefined;
}) {
  const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Button } =
    useUiKit();
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: copy,
    data: { type: "card", cell: cellKey(bucketId, lane), rowId: row.__meta.id },
    disabled: readOnly,
  });
  const tone =
    opts.card.priority_field && !hidePriority
      ? priorityTone(row[opts.card.priority_field], schema.fields[opts.card.priority_field])
      : null;
  const title = String(row[opts.card.title_field] ?? "") || row.__meta.id;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === "Enter") onOpen(row);
    else if (
      (e.key === "m" || e.key === "M") &&
      onMoveTo &&
      !isDragging &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onMoveTo();
    }
  };
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="udc-lanes-reveal-host udc:relative udc:min-w-0"
    >
      {/* biome-ignore lint/a11y/useSemanticElements: a <button> cannot hold the card's headings */}
      <div
        ref={setActivatorNodeRef}
        data-testid="kanban-card"
        data-card-id={row.__meta.id}
        data-bucket-id={bucketId}
        data-lane={lane}
        data-dragging={isDragging || undefined}
        data-landed={landed ? "" : undefined}
        {...attributes}
        {...listeners}
        onKeyDown={onKeyDown}
        role="button"
        tabIndex={0}
        aria-keyshortcuts={onMoveTo ? "M" : undefined}
        onClick={() => onOpen(row)}
        className={cn(
          "udc-kanban-card",
          cardShellClass(tone, opts),
          "udc:outline-none udc:transition-[box-shadow,border-color] udc:hover:border-border-strong udc:hover:shadow-sm udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
          readOnly
            ? "udc:cursor-pointer"
            : "udc:cursor-grab udc:touch-manipulation udc:active:cursor-grabbing",
          isDragging && "udc:opacity-40",
        )}
      >
        <KanbanCardBody row={row} opts={opts} schema={schema} hidePriority={hidePriority} />
      </div>
      {onMoveTo && !isDragging ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              data-testid="kanban-card-menu"
              aria-label={t("APP", "KANBAN_CARD_MENU", { name: title })}
              onPointerDown={(e) => e.stopPropagation()}
              className="udc-lanes-reveal udc:absolute udc:top-1 udc:right-1 udc:size-6 udc:bg-surface/90 udc:text-muted-foreground udc:hover:text-foreground"
            >
              <MoreHorizontal className="udc:size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem data-testid="kanban-move-to" onSelect={onMoveTo}>
              <MoveRight />
              {t("APP", "KANBAN_MOVE_TO")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

export interface LaneCellProps {
  bucket: Bucket;
  lane: KanbanLane;
  /** The copies drawn in the cell, in order (during a drag, where they are drawn). */
  copies: readonly string[];
  rowOf: (copy: string) => Row | undefined;
  opts: KanbanOptions;
  schema: SchemaDoc;
  readOnly: boolean;
  hidePriority: boolean;
  /** The last lane: the bucket's foot is rounded. */
  last: boolean;
  /** The host refused the dragged card here: no target, dimmed. */
  refused: boolean;
  /** J12: the host's `canDrop` answered `"warn"`: a target, marked `data-drop-warning`. */
  warning?: boolean;
  /** The dragged card is over this cell. */
  target: boolean;
  /** K3: the cards that have just landed, and the lane each landed in. */
  landed?: Landed | undefined;
  /** Its lane is folded: the count alone, on one line; no target. */
  laneFolded?: boolean;
  /** Its column is folded: a count pill instead of the cards; no target. */
  columnFolded?: boolean;
  /** In the lanes grid: `role="gridcell"`, labelled by its column and its lane (these ids). */
  grid?: { labelledBy: string; colIndex: number } | undefined;
  /** Quick-adds waiting for the server in this cell. */
  pending: readonly { key: number; title: string }[];
  onOpen: (row: Row) => void;
  onQuickAdd: (title: string) => void;
  /** "Move to…" for one of its copies; none on a read-only board. */
  onMoveTo?: ((copy: string) => void) | undefined;
}

/** What a folded cell shows instead of its cards: its count, "–" for none. */
function CountPill({ n }: { n: number }) {
  const { t, intlLocale } = useI18n();
  const shown = new Intl.NumberFormat(intlLocale).format(n);
  return (
    <span
      data-testid="kanban-cell-count"
      data-count={n}
      title={t("APP", "KANBAN_CELL_COUNT", { n: shown })}
      className={cn(
        "udc:inline-flex udc:h-6 udc:shrink-0 udc:items-center udc:self-center udc:rounded-full udc:px-2.5 udc:text-xs udc:whitespace-nowrap udc:tabular-nums",
        n > 0
          ? "udc:border udc:border-border udc:bg-surface udc:text-foreground"
          : "udc:text-muted-foreground",
      )}
    >
      {n > 0 ? shown : "–"}
    </span>
  );
}

/** One cell (bucket × lane): its cards in bucket order, "show more", and "+ Add" at the foot. */
export function LaneCell(props: LaneCellProps) {
  const { Button } = useUiKit();
  const { t, intlLocale } = useI18n();
  const { bucket, lane, copies, opts, readOnly } = props;
  const key = cellKey(bucket.id, lane.key);
  const folded = Boolean(props.laneFolded || props.columnFolded);
  const [visible, setVisible] = useState(opts.buckets.max_visible_tickets);
  const { setNodeRef } = useDroppable({
    id: cellDndId(key),
    data: { type: "cell", cell: key },
    disabled: props.refused || folded,
  });
  const shown = copies.slice(0, visible);
  const hidden = copies.length - shown.length;
  const showAdd = opts.buckets.show_add_ticket_button && !readOnly;
  const addVisibility = addTicketVisibility(opts.buckets, true);
  return (
    <div
      ref={setNodeRef}
      data-testid="kanban-cell"
      data-bucket-id={bucket.id}
      data-lane={lane.key}
      data-count={copies.length}
      data-folded={folded || undefined}
      data-drop-refused={props.refused || undefined}
      data-drop-warning={props.warning ? "" : undefined}
      data-drop-target={props.target || undefined}
      {...(props.grid
        ? {
            role: "gridcell",
            "aria-labelledby": props.grid.labelledBy,
            "aria-colindex": props.grid.colIndex,
          }
        : {})}
      className={cn(
        "udc-kanban-cell",
        showAdd && addVisibility === "hover" && "udc-add-reveal-host",
        "udc:relative udc:flex udc:min-w-0 udc:flex-col udc:gap-2 udc:border-x udc:border-border/80 udc:bg-muted/45 udc:p-2 udc:dark:bg-muted/30",
        // A hairline above each cell, inset from the bucket's sides: a divider, not a table rule.
        "udc:before:pointer-events-none udc:before:absolute udc:before:inset-x-3 udc:before:top-0 udc:before:h-px udc:before:bg-border udc:before:content-['']",
        props.laneFolded ? "udc:justify-center udc:py-1.5" : "udc:min-h-24",
        props.columnFolded && "udc:bg-muted/70 udc:dark:bg-muted/50",
        props.columnFolded && !props.laneFolded && "udc:pt-3",
        props.last && "udc:rounded-b-xl udc:border-b",
        props.warning && !props.target && "udc:ring-1 udc:ring-sem-warning/60 udc:ring-inset",
        props.target &&
          (props.warning
            ? "udc:bg-sem-warning-bg udc:ring-2 udc:ring-sem-warning udc:ring-inset udc:dark:bg-sem-warning-bg"
            : "udc:bg-ring/10 udc:ring-2 udc:ring-ring udc:ring-inset udc:dark:bg-ring/10"),
        props.refused && "udc:opacity-45 udc:saturate-50",
      )}
    >
      {folded ? (
        <CountPill n={copies.length} />
      ) : (
        <>
          <SortableContext
            id={cellDndId(key)}
            items={shown as string[]}
            strategy={verticalListSortingStrategy}
          >
            {shown.map((copy) => {
              const row = props.rowOf(copy);
              const moveTo = props.onMoveTo;
              return row ? (
                <LaneCard
                  key={copy}
                  row={row}
                  copy={copy}
                  bucketId={bucket.id}
                  lane={lane.key}
                  opts={opts}
                  schema={props.schema}
                  readOnly={readOnly}
                  hidePriority={props.hidePriority}
                  landed={props.landed?.get(row.__meta.id) === lane.key}
                  onOpen={props.onOpen}
                  onMoveTo={moveTo ? () => moveTo(copy) : undefined}
                />
              ) : null;
            })}
          </SortableContext>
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
          {props.pending.map((p) => (
            <PendingCard key={p.key} title={p.title} />
          ))}
          {showAdd ? (
            <QuickAdd
              where="bottom"
              className="udc:mt-auto"
              visibility={addVisibility}
              onAdd={props.onQuickAdd}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/** A column's head in the lanes board's header row: the plain column's header content. */
export function LaneColumnHead({
  bucket,
  count,
  opts,
  readOnly,
  onRename,
  onDelete,
  moves,
  actions = ALL_BUCKET_ACTIONS,
  folded = false,
  onFold,
  nameId,
  colIndex,
  className,
}: {
  bucket: Bucket;
  /** The column's cards across the lanes, each once. */
  count: number;
  opts: KanbanOptions;
  readOnly: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
  /** Move left / Move right in the column menu (`bucketMoves`); none: no reordering. */
  moves?: BucketMoves | undefined;
  /** What the host's `bucketActions` allows for this bucket (all, without one). */
  actions?: BucketActionsAllowed | undefined;
  folded?: boolean;
  /** Fold or unfold the column; none: no fold button (a phone-width board). */
  onFold?: (() => void) | undefined;
  /** The name's id: the column's cells are labelled by it. */
  nameId?: string | undefined;
  /** In the lanes grid: `role="columnheader"` at this column index. */
  colIndex?: number | undefined;
  className?: string | undefined;
}) {
  // `bucketActions().move === false` holds this column's head still.
  const sortable = Boolean(opts.board.buckets_sortable) && !readOnly && actions.move;
  const head = headHeight(opts);
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: bucketDndId(bucket.id),
    data: { type: "bucket", bucketId: bucket.id },
    disabled: { draggable: !sortable, droppable: false },
  });
  return (
    <header
      ref={setNodeRef}
      {...(sortable ? { ...attributes, ...listeners } : {})}
      {...(colIndex !== undefined ? { role: "columnheader", "aria-colindex": colIndex } : {})}
      data-testid="kanban-column-header"
      data-bucket-id={bucket.id}
      data-bucket-name={bucket.label}
      data-count={count}
      data-folded={folded || undefined}
      style={{ ...head.style, transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        head.className,
        "udc-lanes-reveal-host udc:relative udc:flex udc:min-w-0 udc:items-center udc:gap-2 udc:rounded-t-xl udc:border udc:border-b-0 udc:border-border/80 udc:bg-muted/45 udc:pr-1.5 udc:pl-3 udc:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:dark:bg-muted/30",
        folded && "udc:gap-1.5 udc:bg-muted/70 udc:pl-2.5 udc:dark:bg-muted/50",
        sortable && "udc:cursor-grab udc:active:cursor-grabbing",
        isDragging && "udc:z-10 udc:opacity-60",
        className,
      )}
    >
      <BucketHeadParts
        bucket={bucket}
        count={count}
        opts={opts}
        readOnly={readOnly}
        onRename={onRename}
        onDelete={onDelete}
        moves={moves}
        onFold={onFold}
        actions={actions}
        nameId={nameId}
        folded={folded}
      >
        {onFold ? <ColumnFoldButton name={bucket.label} folded={folded} onToggle={onFold} /> : null}
      </BucketHeadParts>
    </header>
  );
}

/**
 * A lane's head at the left (`role="rowheader"`): its fold chevron, its colour, its label and
 * its count; it stays while the board scrolls sideways. Folded, all of it on one line.
 * Sticky from the first pixel of a sideways scroll (`STICKY_LEFT`).
 */
export function LaneHead({
  lane,
  count,
  field,
  folded = false,
  onFold,
  labelId,
  countLabel,
}: {
  lane: KanbanLane;
  count: number;
  field: string;
  folded?: boolean;
  onFold: () => void;
  /** The label's id: the lane's cells are labelled by it. */
  labelId: string;
  /**
   * `lanes.count_label`: the count with the cards' noun ("6 tickets") from this collection's
   * `TBL_<COLLECTION>.KANBAN_LANE_COUNT_LABEL`, else the library's ("6 cards"). Absent: the bare
   * number.
   */
  countLabel?: { collection: string } | undefined;
}) {
  const { t, tMaybe, intlLocale } = useI18n();
  const n = new Intl.NumberFormat(intlLocale).format(count);
  const shown = countLabel
    ? (tMaybe(tableSection(countLabel.collection), "KANBAN_LANE_COUNT_LABEL", { n: count }) ??
      t("APP", "KANBAN_LANE_COUNT_LABEL", { n: count }))
    : n;
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: its fold button is the tab stop
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's
    <div
      role="rowheader"
      aria-colindex={1}
      data-testid="kanban-lane-header"
      data-folded={folded || undefined}
      className={cn(
        STICKY_LEFT,
        "udc:flex udc:min-w-0 udc:border-t udc:border-border udc:pr-2",
        folded
          ? "udc:flex-row udc:items-center udc:justify-between udc:gap-1 udc:py-1.5"
          : "udc:flex-col udc:items-start udc:gap-1 udc:py-2.5",
      )}
    >
      <span
        className="udc:-ml-1 udc:flex udc:w-full udc:min-w-0 udc:items-center udc:gap-1 udc:text-[13px] udc:font-medium"
        title={lane.label}
      >
        <FoldButton
          folded={folded}
          testId="kanban-lane-fold"
          label={t("APP", folded ? "KANBAN_UNFOLD" : "KANBAN_FOLD", { name: lane.label })}
          icon={
            <ChevronRight
              className={cn(
                "udc-lanes-chevron udc:size-4 udc:transition-transform",
                !folded && "udc:rotate-90",
              )}
            />
          }
          onToggle={onFold}
        />
        <span
          aria-hidden
          data-part="lane-dot"
          className={cn(
            "udc:size-2.5 udc:shrink-0 udc:rounded-full",
            lane.color
              ? TONE_DOT[lane.color]
              : "udc:bg-transparent udc:ring-1 udc:ring-border-strong",
          )}
        />
        <span
          id={labelId}
          className={cn(
            "udc:ml-0.5 udc:truncate",
            lane.value === null && "udc:text-muted-foreground",
          )}
          data-testid="kanban-lane-label"
          data-field={field}
        >
          {lane.label}
        </span>
      </span>
      <span
        data-testid="kanban-lane-count"
        data-count={count}
        data-count-label={countLabel ? true : undefined}
        title={t("APP", "KANBAN_LANE_COUNT", { n })}
        className={cn(
          "udc:shrink-0 udc:text-xs udc:text-muted-foreground udc:tabular-nums",
          countLabel && "udc:whitespace-nowrap",
          !folded && "udc:pl-[2.125rem]",
        )}
      >
        {shown}
      </span>
    </div>
  );
}

/**
 * The corner over the lane heads (`role="columnheader"`): "fold / unfold every lane" and the
 * lane field's name (or the host's `kanbanLanes.cornerLabel`); stays put both ways, sideways
 * from the first pixel (`STICKY_LEFT`).
 */
export function LaneCorner({
  field,
  label,
  allFolded,
  onFoldAll,
}: {
  field: string;
  /** K4: drawn instead of the field's name; `""`: no text. Absent: the field's name. */
  label?: string | undefined;
  /** Every lane is folded: the button unfolds them. */
  allFolded: boolean;
  onFoldAll: () => void;
}) {
  const { t } = useI18n();
  const text = label ?? humanize(field);
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: its fold button is the tab stop
    // biome-ignore lint/a11y/useSemanticElements: an ARIA grid's header, not a table's
    <div
      role="columnheader"
      aria-colindex={1}
      data-testid="kanban-lanes-corner"
      className={cn(
        "udc-lanes-reveal-host",
        STICKY_LEFT,
        "udc:flex udc:min-h-11 udc:min-w-0 udc:items-center udc:gap-1 udc:text-xs udc:font-medium udc:text-muted-foreground",
      )}
    >
      {/* L2: the corner's surface, its 16 px padding to the left and the gap to the right
          included (the lanes' one is `LaneHeadSurface`); behind the corner's content. */}
      <span
        aria-hidden
        data-part="lane-head-surface"
        className="udc:absolute udc:-top-px udc:bottom-0 udc:-right-3 udc:-left-4 udc:-z-10"
        style={LANE_HEAD_SURFACE_STYLE}
      />
      <span className="udc:-ml-1 udc:flex">
        <FoldButton
          folded={allFolded}
          testId="kanban-fold-all"
          label={t("APP", allFolded ? "KANBAN_UNFOLD_ALL" : "KANBAN_FOLD_ALL")}
          icon={
            allFolded ? (
              <ChevronsUpDown className="udc:size-4" />
            ) : (
              <ChevronsDownUp className="udc:size-4" />
            )
          }
          reveal
          onToggle={onFoldAll}
        />
      </span>
      {text ? (
        <span data-part="corner-label" className="udc:truncate">
          {text}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The lane a phone-width board shows (`kanban-lane-picker`): each lane with its count, in the
 * board's lane order.
 */
export function LanePicker({
  lanes,
  counts,
  value,
  onChange,
}: {
  lanes: readonly KanbanLane[];
  counts: Readonly<Record<string, number>>;
  value: string;
  onChange: (lane: string) => void;
}) {
  const { NativeSelect } = useUiKit();
  const { t, intlLocale } = useI18n();
  const fmt = new Intl.NumberFormat(intlLocale);
  return (
    <div className="udc:flex udc:min-w-0 udc:items-center udc:gap-2 udc:px-4 udc:pt-3 udc:text-xs udc:font-medium udc:text-muted-foreground">
      <span className="udc:shrink-0">{t("APP", "KANBAN_LANE_PICKER")}:</span>
      <NativeSelect
        data-testid="kanban-lane-picker"
        aria-label={t("APP", "KANBAN_LANE_PICKER")}
        className="udc:h-8 udc:min-w-0 udc:flex-1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {lanes.map((l) => (
          <option key={l.key} value={l.key}>
            {`${l.label} (${fmt.format(counts[l.key] ?? 0)})`}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** "Lanes:" — the lane field a person picks from `lanes.fields`, or none. */
export function LanesSelect({
  fields,
  value,
  onChange,
}: {
  fields: readonly string[];
  value: string | null;
  onChange: (field: string | null) => void;
}) {
  const { NativeSelect } = useUiKit();
  const { t } = useI18n();
  const choices = value && !fields.includes(value) ? [value, ...fields] : fields;
  return (
    <div className="udc:flex udc:items-center udc:gap-2 udc:px-4 udc:pt-3 udc:text-xs udc:font-medium udc:text-muted-foreground">
      <span>{t("APP", "KANBAN_LANES")}:</span>
      <NativeSelect
        data-testid="kanban-lanes-select"
        aria-label={t("APP", "KANBAN_LANES")}
        className="udc:h-8 udc:w-44"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">{t("APP", "KANBAN_LANES_NONE")}</option>
        {choices.map((f) => (
          <option key={f} value={f}>
            {humanize(f)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export { SURFACE as LANES_SURFACE };
