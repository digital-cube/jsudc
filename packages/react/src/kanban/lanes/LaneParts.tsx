import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { KanbanOptions, Row, SchemaDoc } from "@jsudc/core";
import { type KeyboardEvent, useState } from "react";
import { useI18n } from "../../i18n/i18n.js";
import { humanize } from "../../lib/storage.js";
import { cn } from "../../lib/utils.js";
import { useUiKit } from "../../ui-kit/context.js";
import { cardShellClass, KanbanCardBody, PendingCard, TONE_DOT } from "../KanbanCard.js";
import { BucketHeadParts, bucketDndId, QuickAdd } from "../KanbanColumn.js";
import { type Bucket, priorityTone } from "../model.js";
import { cellKey, type KanbanLane } from "./model.js";

/** The dnd-kit id of a cell: its droppable, and its cards' sortable container. */
export const cellDndId = (key: string) => `cell:${key}`;

/** What the lanes board's sticky parts stand on: covers what scrolls under them. */
const SURFACE = "udc:bg-background";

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
  onOpen,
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
  onOpen: (row: Row) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: copy,
    data: { type: "card", cell: cellKey(bucketId, lane), rowId: row.__meta.id },
    disabled: readOnly,
  });
  const tone =
    opts.card.priority_field && !hidePriority
      ? priorityTone(row[opts.card.priority_field], schema.fields[opts.card.priority_field])
      : null;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(e);
    if (e.key === "Enter" && !e.defaultPrevented) onOpen(row);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a <button> cannot hold the card's headings
    <div
      ref={setNodeRef}
      data-testid="kanban-card"
      data-card-id={row.__meta.id}
      data-bucket-id={bucketId}
      data-lane={lane}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      role="button"
      tabIndex={0}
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
  /** The dragged card is over this cell. */
  target: boolean;
  /** Quick-adds waiting for the server in this cell. */
  pending: readonly { key: number; title: string }[];
  onOpen: (row: Row) => void;
  onQuickAdd: (title: string) => void;
}

/** One cell (bucket × lane): its cards in bucket order, "show more", and "+ Add" at the foot. */
export function LaneCell(props: LaneCellProps) {
  const { Button } = useUiKit();
  const { t, intlLocale } = useI18n();
  const { bucket, lane, copies, opts, readOnly } = props;
  const key = cellKey(bucket.id, lane.key);
  const [visible, setVisible] = useState(opts.buckets.max_visible_tickets);
  const { setNodeRef } = useDroppable({
    id: cellDndId(key),
    data: { type: "cell", cell: key },
    disabled: props.refused,
  });
  const shown = copies.slice(0, visible);
  const hidden = copies.length - shown.length;
  const showAdd = opts.buckets.show_add_ticket_button && !readOnly;
  return (
    <div
      ref={setNodeRef}
      data-testid="kanban-cell"
      data-bucket-id={bucket.id}
      data-lane={lane.key}
      data-count={copies.length}
      data-drop-refused={props.refused || undefined}
      data-drop-target={props.target || undefined}
      className={cn(
        "udc-kanban-cell",
        "udc:relative udc:flex udc:min-h-24 udc:min-w-0 udc:flex-col udc:gap-2 udc:border-x udc:border-border/80 udc:bg-muted/45 udc:p-2 udc:dark:bg-muted/30",
        // A hairline above each cell, inset from the bucket's sides: a divider, not a table rule.
        "udc:before:pointer-events-none udc:before:absolute udc:before:inset-x-3 udc:before:top-0 udc:before:h-px udc:before:bg-border udc:before:content-['']",
        props.last && "udc:rounded-b-xl udc:border-b",
        props.target &&
          "udc:bg-ring/10 udc:ring-2 udc:ring-ring udc:ring-inset udc:dark:bg-ring/10",
        props.refused && "udc:opacity-45 udc:saturate-50",
      )}
    >
      <SortableContext
        id={cellDndId(key)}
        items={shown as string[]}
        strategy={verticalListSortingStrategy}
      >
        {shown.map((copy) => {
          const row = props.rowOf(copy);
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
              onOpen={props.onOpen}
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
          {t("APP", "KANBAN_SHOW_MORE", { n: new Intl.NumberFormat(intlLocale).format(hidden) })}
        </Button>
      ) : null}
      {props.pending.map((p) => (
        <PendingCard key={p.key} title={p.title} />
      ))}
      {showAdd ? (
        <div className="udc:mt-auto">
          <QuickAdd where="bottom" onAdd={props.onQuickAdd} />
        </div>
      ) : null}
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
}: {
  bucket: Bucket;
  /** The column's cards across the lanes, each once. */
  count: number;
  opts: KanbanOptions;
  readOnly: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const sortable = opts.board.buckets_sortable && !readOnly;
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: bucketDndId(bucket.id),
    data: { type: "bucket", bucketId: bucket.id },
    disabled: { draggable: !sortable, droppable: false },
  });
  return (
    <header
      ref={setNodeRef}
      {...(sortable ? { ...attributes, ...listeners } : {})}
      data-testid="kanban-column-header"
      data-bucket-id={bucket.id}
      data-bucket-name={bucket.label}
      data-count={count}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "udc:relative udc:flex udc:h-11 udc:min-w-0 udc:items-center udc:gap-2 udc:rounded-t-xl udc:border udc:border-b-0 udc:border-border/80 udc:bg-muted/45 udc:pr-1.5 udc:pl-3 udc:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:dark:bg-muted/30",
        sortable && "udc:cursor-grab udc:active:cursor-grabbing",
        isDragging && "udc:z-10 udc:opacity-60",
      )}
    >
      <BucketHeadParts
        bucket={bucket}
        count={count}
        opts={opts}
        readOnly={readOnly}
        onRename={onRename}
        onDelete={onDelete}
      />
    </header>
  );
}

/** A lane's head at the left: its colour, its label and its count; it stays while the board scrolls sideways. */
export function LaneHead({
  lane,
  count,
  field,
}: {
  lane: KanbanLane;
  count: number;
  field: string;
}) {
  const { t, intlLocale } = useI18n();
  const n = new Intl.NumberFormat(intlLocale).format(count);
  return (
    <div
      data-testid="kanban-lane-header"
      className={cn(
        "udc:sticky udc:left-0 udc:z-10 udc:flex udc:min-w-0 udc:flex-col udc:items-start udc:gap-1 udc:border-t udc:border-border udc:py-2.5 udc:pr-2 udc:pl-1",
        SURFACE,
      )}
      // What scrolls under the gap to the first column stays hidden.
      style={{ boxShadow: "0.75rem 0 0 var(--background)" }}
    >
      <span
        className="udc:flex udc:w-full udc:min-w-0 udc:items-center udc:gap-1.5 udc:text-[13px] udc:font-medium"
        title={lane.label}
      >
        <span
          aria-hidden
          className={cn(
            "udc:size-2.5 udc:shrink-0 udc:rounded-full",
            lane.color
              ? TONE_DOT[lane.color]
              : "udc:bg-transparent udc:ring-1 udc:ring-border-strong",
          )}
        />
        <span
          className={cn("udc:truncate", lane.value === null && "udc:text-muted-foreground")}
          data-testid="kanban-lane-label"
          data-field={field}
        >
          {lane.label}
        </span>
      </span>
      <span
        data-testid="kanban-lane-count"
        data-count={count}
        title={t("APP", "KANBAN_LANE_COUNT", { n })}
        className="udc:pl-4 udc:text-xs udc:text-muted-foreground udc:tabular-nums"
      >
        {n}
      </span>
    </div>
  );
}

/** The corner over the lane heads: the lane field's name; stays put both ways. */
export function LaneCorner({ field }: { field: string }) {
  return (
    <div
      className={cn(
        "udc:sticky udc:left-0 udc:z-10 udc:flex udc:h-11 udc:min-w-0 udc:items-center udc:pl-1 udc:text-xs udc:font-medium udc:text-muted-foreground",
        SURFACE,
      )}
      style={{ boxShadow: "0.75rem 0 0 var(--background)" }}
    >
      <span className="udc:truncate">{humanize(field)}</span>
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
