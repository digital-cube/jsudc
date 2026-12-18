import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type ColumnColor,
  type KanbanOptions,
  lookupOf,
  type Row,
  type SchemaDoc,
} from "@jsudc/core";
import { CalendarDays, type LucideIcon } from "lucide-react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { avatarTone, initials } from "../cards/cardModel.js";
import { useI18n } from "../i18n/i18n.js";
import { LUCIDE_ICONS } from "../icons/lucide.generated.js";
import { bareIconName, LEGACY_ICON_NAMES } from "../icons/names.js";
import { type IconRegistry, registeredIcon, useIconRegistry } from "../icons/registry.js";
import { cn } from "../lib/utils.js";
import { useLookupLabels } from "../lookup/LookupValue.js";
import { NO_ROW_ACTIVATE } from "../rows/useRowActivation.js";
import { BADGE_TONE, fieldValueText, formatDate } from "../table/format.js";
import { useUdcClock } from "../time/clock.js";
import { useTimezone } from "../time/timezone.js";
import { useUiKit } from "../ui-kit/context.js";
import { useKanbanCardMenu } from "./CardMenu.js";
import { warnUnknownCardIcon } from "./cardIcon.js";
import { useKanbanCardLook } from "./cardLook.js";
import { type CardTag, useCardTags } from "./cardTags.js";
import { isOverdue, priorityTone } from "./model.js";

/** Literal classes, so Tailwind sees them. */
export const TONE_BORDER: Record<ColumnColor, string> = {
  default: "udc:border-l-border-strong",
  accent: "udc:border-l-sem-accent",
  success: "udc:border-l-sem-success",
  warning: "udc:border-l-sem-warning",
  danger: "udc:border-l-sem-danger",
  info: "udc:border-l-sem-info",
  muted: "udc:border-l-sem-muted/60",
};

export const TONE_DOT: Record<ColumnColor, string> = {
  default: "udc:bg-border-strong",
  accent: "udc:bg-sem-accent",
  success: "udc:bg-sem-success",
  warning: "udc:bg-sem-warning",
  danger: "udc:bg-sem-danger",
  info: "udc:bg-sem-info",
  muted: "udc:bg-sem-muted",
};

const AVATAR: Record<ColumnColor, string> = {
  default: "udc:bg-muted udc:text-muted-foreground",
  accent: "udc:bg-sem-accent-bg udc:text-sem-accent",
  success: "udc:bg-sem-success-bg udc:text-sem-success",
  warning: "udc:bg-sem-warning-bg udc:text-sem-warning",
  danger: "udc:bg-sem-danger-bg udc:text-sem-danger",
  info: "udc:bg-sem-info-bg udc:text-sem-info",
  muted: "udc:bg-sem-muted-bg udc:text-sem-muted",
};

const MAX_AVATARS = 3;

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : [];

const clamp = (lines: number): CSSProperties => ({
  display: "-webkit-box",
  WebkitBoxOrient: "vertical",
  WebkitLineClamp: lines,
  overflow: "hidden",
});

export { type KanbanCardLook, KanbanCardLookProvider } from "./cardLook.js";

/**
 * The component `card.body_icon` names: the host's registered icon, else the bundled lucide icon
 * of that name (`building-2` and `lucide:building-2` alike; a legacy bare name as its lucide
 * one), else `null` — an unknown name draws nothing, not the fallback circle.
 */
export function cardBodyIcon(name: string, icons: IconRegistry | undefined): LucideIcon | null {
  const own = registeredIcon(icons, name);
  if (own) return own;
  const bare = bareIconName(name);
  const lucide = Object.hasOwn(LUCIDE_ICONS, bare) ? LUCIDE_ICONS[bare] : undefined;
  if (lucide) return lucide;
  const legacy = Object.hasOwn(LEGACY_ICON_NAMES, bare) ? LEGACY_ICON_NAMES[bare] : undefined;
  return (legacy && LUCIDE_ICONS[legacy]) || null;
}

/**
 * A tag's box. Grey (`tags_color: none`, or a value with no colour) is the tag as it always was;
 * a coloured one is the badge (or the lookup chip) of its value: no border, its tone's ground
 * and text. Height and type follow `--udc-chip-height` / `--udc-chip-font-size` /
 * `--udc-chip-font-weight`, the lookup chip's variables, each with the old value as fallback.
 */
const TAG_BOX =
  "udc:inline-flex udc:max-w-full udc:h-[var(--udc-chip-height,1.25rem)] udc:items-center udc:rounded-full udc:px-2 udc:text-[length:var(--udc-chip-font-size,11px)]";

/** A lookup colour that is no tone: the host's `--udc-chip-bg` / `--udc-chip-fg`, as the chip. */
const NAMED_TAG: CSSProperties = {
  backgroundColor: "var(--udc-chip-bg, var(--muted))",
  color: "var(--udc-chip-fg, var(--foreground))",
};

function Tag({ tag }: { tag: CardTag }) {
  const colored = tag.tone !== null || tag.color !== undefined;
  return (
    <span
      data-testid="kanban-card-tag"
      data-tag={tag.key}
      data-tone={tag.tone ?? undefined}
      data-color={tag.color}
      title={tag.label}
      style={tag.color !== undefined ? NAMED_TAG : undefined}
      className={cn(
        TAG_BOX,
        colored
          ? "udc:font-[number:var(--udc-chip-font-weight,500)]"
          : "udc:border udc:border-border udc:bg-muted/60 udc:text-muted-foreground",
        tag.tone && BADGE_TONE[tag.tone],
        // The lookup chip's class, so a host's `.udc-lookup-chip[data-color=…]` rule colours it.
        tag.color !== undefined && "udc-lookup-chip",
      )}
    >
      <span className="udc:truncate">{tag.label}</span>
    </span>
  );
}

export interface KanbanCardBodyProps {
  row: Row;
  opts: KanbanOptions;
  schema: SchemaDoc;
  /** Leave the priority dot out (the lanes board, in lanes by the priority field). */
  hidePriority?: boolean | undefined;
  /** M1: the card menu's trigger, for `renderCardBody`'s `ctx.menu` (`null`: none). */
  menu?: ReactNode;
}

/**
 * What a card shows; the sortable wrapper, the drag overlay and the lanes board all draw it: the
 * host's `renderCardBody` when it gives something for the row, else the kanban's own.
 */
export function KanbanCardBody(props: KanbanCardBodyProps) {
  const { renderCardBody } = useKanbanCardLook();
  const own = renderCardBody?.(props.row, {
    opts: props.opts,
    schema: props.schema,
    menu: props.menu ?? null,
  });
  if (own !== undefined) return <>{own}</>;
  return (
    <BuiltInCardBody
      row={props.row}
      opts={props.opts}
      schema={props.schema}
      hidePriority={props.hidePriority}
    />
  );
}

function BuiltInCardBody({ row, opts, schema, hidePriority }: Omit<KanbanCardBodyProps, "menu">) {
  const { t, locale, intlLocale, datePatterns } = useI18n();
  const { timeZone } = useTimezone();
  const { columns } = useKanbanCardLook();
  const icons = useIconRegistry();
  const { card, cards } = opts;
  const title = String(row[card.title_field] ?? "");
  const body = card.body_field ? row[card.body_field] : null;
  const priority = card.priority_field ? row[card.priority_field] : null;
  const tone =
    card.priority_field && !hidePriority
      ? priorityTone(priority, schema.fields[card.priority_field])
      : null;
  const tags = useCardTags(
    card.tags_field ? row[card.tags_field] : undefined,
    opts,
    schema,
    columns,
  );
  const BodyIcon = card.body_icon ? cardBodyIcon(card.body_icon, icons) : null;
  if (card.body_icon && !BodyIcon) warnUnknownCardIcon(card.body_icon);
  const shownTags = tags.slice(0, cards.tags_max_visible);
  const due = card.due_field ? row[card.due_field] : null;
  // Against the host's clock (`UdcClockProvider`), read as the card draws.
  const clock = useUdcClock();
  const overdue = isOverdue(due, new Date(clock()));
  // A lookup_array of people shows their labels, not their keys.
  const assigneesDef = card.assignees_field ? schema.fields[card.assignees_field] : undefined;
  const assigneeLabels = useLookupLabels(
    lookupOf(assigneesDef) ? assigneesDef : undefined,
    card.assignees_field ? row[card.assignees_field] : undefined,
    card.assignees_field,
  );
  const people = !card.assignees_field
    ? []
    : lookupOf(assigneesDef)
      ? assigneeLabels
      : strings(row[card.assignees_field]);
  // A date field of the footer in the app's pattern (`dateFormat` / `dateTimeFormat`), when set.
  const footer = (card.footer_fields ?? [])
    .filter((f) => row[f] !== null && row[f] !== undefined && row[f] !== "")
    .map((f) =>
      fieldValueText(
        row[f],
        schema.fields[f],
        columns?.find((c) => c.field === f),
        locale,
        intlLocale,
        timeZone,
        datePatterns,
      ),
    );
  const compact = cards.density === "compact";

  return (
    <div
      className={cn(
        "udc:flex udc:flex-col",
        compact ? "udc:gap-1.5 udc:px-2.5 udc:py-2" : "udc:gap-2 udc:px-3 udc:py-2.5",
      )}
    >
      <div className="udc:flex udc:items-start udc:gap-2">
        {tone ? (
          <span
            aria-hidden
            data-testid="kanban-priority-dot"
            className={cn("udc:mt-1.5 udc:size-2 udc:shrink-0 udc:rounded-full", TONE_DOT[tone])}
          />
        ) : null}
        <h4
          data-testid="kanban-card-title"
          className="udc:min-w-0 udc:flex-1 udc:text-[13px] udc:leading-5 udc:font-medium udc:break-words"
          style={clamp(cards.title_lines)}
          title={title}
        >
          {title || <span className="udc:text-muted-foreground/60">—</span>}
        </h4>
      </div>
      {typeof body === "string" && body && cards.body_lines > 0 ? (
        <p
          data-testid="kanban-card-body"
          className="udc:text-xs udc:leading-[1.35rem] udc:text-muted-foreground"
          style={clamp(cards.body_lines)}
        >
          {BodyIcon ? (
            <BodyIcon
              aria-hidden
              data-testid="kanban-card-body-icon"
              className="udc:relative udc:-top-px udc:mr-1 udc:inline-block udc:size-3.5 udc:align-middle udc:text-muted-foreground"
            />
          ) : null}
          {body}
        </p>
      ) : null}
      {shownTags.length ? (
        <div className="udc:flex udc:flex-wrap udc:gap-1" data-testid="kanban-card-tags">
          {shownTags.map((tag) => (
            <Tag key={tag.key} tag={tag} />
          ))}
          {tags.length > shownTags.length ? (
            <span
              data-testid="kanban-card-tags-more"
              className="udc:inline-flex udc:h-[var(--udc-chip-height,1.25rem)] udc:items-center udc:px-1 udc:text-[length:var(--udc-chip-font-size,11px)] udc:text-muted-foreground"
            >
              +{tags.length - shownTags.length}
            </span>
          ) : null}
        </div>
      ) : null}
      {due || people.length || footer.length ? (
        <div className="udc:flex udc:min-h-6 udc:items-center udc:gap-2 udc:text-[11px] udc:text-muted-foreground">
          {footer.length ? (
            <span
              className="udc:truncate udc:font-mono udc:tabular-nums"
              data-testid="kanban-card-footer"
            >
              {footer.join(" · ")}
            </span>
          ) : null}
          {typeof due === "string" && due ? (
            <span
              data-testid="kanban-card-due"
              data-overdue={overdue || undefined}
              title={overdue ? t("APP", "KANBAN_OVERDUE") : undefined}
              className={cn(
                "udc:inline-flex udc:items-center udc:gap-1 udc:tabular-nums",
                overdue && "udc:font-medium udc:text-sem-danger",
              )}
            >
              <CalendarDays className="udc:size-3" />
              {formatDate(due, intlLocale, datePatterns.date)}
            </span>
          ) : null}
          {people.length ? (
            <span
              className="udc:ml-auto udc:flex udc:-space-x-1"
              data-testid="kanban-card-assignees"
            >
              {people.slice(0, MAX_AVATARS).map((name) => (
                <span
                  key={name}
                  title={name}
                  className={cn(
                    "udc:grid udc:size-6 udc:place-items-center udc:rounded-full udc:text-[10px] udc:font-semibold udc:ring-2 udc:ring-surface",
                    AVATAR[avatarTone(name)],
                  )}
                >
                  {initials(name)}
                </span>
              ))}
              {people.length > MAX_AVATARS ? (
                <span
                  title={people.slice(MAX_AVATARS).join(", ")}
                  className="udc:grid udc:size-6 udc:place-items-center udc:rounded-full udc:bg-muted udc:text-[10px] udc:font-semibold udc:text-muted-foreground udc:ring-2 udc:ring-surface"
                >
                  +{people.length - MAX_AVATARS}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function cardShellClass(tone: ColumnColor | null, opts: KanbanOptions): string {
  return cn(
    "udc:block udc:w-full udc:rounded-lg udc:border udc:border-border udc:bg-surface udc:text-left udc:shadow-xs udc:shadow-black/[0.04]",
    opts.cards.show_priority_left_border && tone && cn("udc:border-l-[3px]", TONE_BORDER[tone]),
  );
}

export function KanbanCard({
  row,
  bucketId,
  opts,
  schema,
  readOnly,
  landed,
  onOpen,
}: Omit<KanbanCardBodyProps, "menu"> & {
  bucketId: string;
  readOnly: boolean;
  /** K3: it has just landed here (`data-landed`). */
  landed?: boolean | undefined;
  onOpen: (row: Row) => void;
}) {
  const id = row.__meta.id;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    data: { type: "card", bucketId },
    disabled: readOnly,
  });
  // M1: the host's card menu (the plain board has no "Move to…" of its own).
  const menu = useKanbanCardMenu(
    { row, opts, schema, board: "plain", bucketId, lane: null, readOnly },
    isDragging,
  );
  const tone = opts.card.priority_field
    ? priorityTone(row[opts.card.priority_field], schema.fields[opts.card.priority_field])
    : null;
  // A field's own trigger (`data-row-activate="false"`, J10) keeps its click and Enter.
  const own = (e: { target: EventTarget | null; currentTarget: EventTarget | null }) =>
    e.target !== e.currentTarget &&
    (e.target as Element | null)?.closest?.(NO_ROW_ACTIVATE) != null;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === "Enter" || e.key === " ") && own(e)) return;
    listeners?.onKeyDown?.(e);
    if (e.key === "Enter" && !e.defaultPrevented) onOpen(row);
  };
  const transformStyle = { transform: CSS.Translate.toString(transform), transition };
  const card = (
    // A div, not a button: the card holds headings and paragraphs. dnd-kit's
    // `attributes` give it the sortable description.
    // biome-ignore lint/a11y/useSemanticElements: a <button> cannot hold the card's headings
    <div
      ref={menu.hasMenu ? setActivatorNodeRef : setNodeRef}
      data-testid="kanban-card"
      data-card-id={id}
      data-bucket-id={bucketId}
      data-dragging={isDragging || undefined}
      data-landed={landed ? "" : undefined}
      style={menu.hasMenu ? undefined : transformStyle}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      role="button"
      // Focusable even when read-only (no drag), so Enter still opens the card.
      tabIndex={0}
      onClick={(e) => {
        if (!own(e)) onOpen(row);
      }}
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
      <KanbanCardBody row={row} opts={opts} schema={schema} menu={menu.inline} />
    </div>
  );
  if (!menu.hasMenu) return card;
  // With a menu, as on the lanes board: the sortable box holds the card's button and, beside
  // it rather than inside it, the corner trigger (when the host does not place it).
  return (
    <div
      ref={setNodeRef}
      style={transformStyle}
      data-part="card-frame"
      className="udc-lanes-reveal-host udc:relative udc:min-w-0"
    >
      {card}
      {menu.corner}
    </div>
  );
}

/** A quick-added card until the server row arrives. */
export function PendingCard({ title }: { title: string }) {
  const { Spinner } = useUiKit();
  return (
    <div
      data-testid="kanban-pending-card"
      className="udc-kanban-card udc:flex udc:items-center udc:gap-2 udc:rounded-lg udc:border udc:border-dashed udc:border-border-strong udc:bg-surface/60 udc:px-3 udc:py-2.5 udc:text-[13px] udc:text-muted-foreground"
    >
      <Spinner className="udc:size-3" />
      <span className="udc:truncate">{title}</span>
    </div>
  );
}
