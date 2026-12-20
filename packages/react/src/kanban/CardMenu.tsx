// M1: a kanban card's menu, on the plain board and the lanes board. The host gives its content
// (`kanban.cardMenu`); the kanban keeps the trigger, the menu's root, the focus and the drag.
import type { KanbanOptions, Row, SchemaDoc } from "@jsudc/core";
import { MoreHorizontal, MoveRight } from "lucide-react";
import { type ReactNode, type SyntheticEvent, useCallback, useLayoutEffect, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import { useKanbanCardLook } from "./cardLook.js";
import type { KanbanCardMenuContext } from "./host.js";

/** What a card hands its menu: the host's `ctx`, and the card's row. */
export interface CardMenuArgs extends Omit<KanbanCardMenuContext, "moveTo"> {
  row: Row;
  opts: KanbanOptions;
  schema: SchemaDoc;
  /** The board's "Move to…" for this card; none on the plain board and when read-only. */
  moveTo?: (() => void) | undefined;
}

/** A card's menu as it will be drawn: the host's items and whether "Move to…" follows them. */
interface CardMenuParts {
  title: string;
  items: ReactNode;
  moveTo: (() => void) | undefined;
  icon: ReactNode;
  /** P14: the host's `cardMenuClassName`, on the menu's content. */
  className: string | undefined;
}

const nothing = (n: ReactNode) => n === null || n === undefined || n === false;

/**
 * The card's menu, or `null` when it has none: neither host items (`cardMenu` for this row) nor
 * the built-in "Move to…" (`moveTo`, unless `cardMenuMoveTo: false`).
 */
function useCardMenuParts(args: CardMenuArgs): CardMenuParts | null {
  const { cardMenu, cardMenuMoveTo, cardMenuIcon, cardMenuClassName } = useKanbanCardLook();
  const { row, moveTo } = args;
  const items = cardMenu
    ? cardMenu(row, {
        opts: args.opts,
        schema: args.schema,
        board: args.board,
        bucketId: args.bucketId,
        lane: args.lane,
        readOnly: args.readOnly,
        moveTo,
      })
    : null;
  const builtIn = cardMenuMoveTo !== false ? moveTo : undefined;
  if (nothing(items) && !builtIn) return null;
  return {
    title: String(row[args.opts.card.title_field] ?? "") || row.__meta.id,
    items: nothing(items) ? null : items,
    moveTo: builtIn,
    icon: cardMenuIcon,
    className: cardMenuClassName,
  };
}

const stop = (e: SyntheticEvent) => e.stopPropagation();

/**
 * The trigger and its menu. A press there never reaches the card: not its drag (`pointerdown`),
 * not its click or its keys (a menu item's, through the portal, included) — so it neither
 * opens nor moves the card, wherever the host placed it.
 */
function CardMenuButton({ parts, corner }: { parts: CardMenuParts; corner: boolean }) {
  const {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    Button,
  } = useUiKit();
  const { t } = useI18n();
  return (
    // A box-less wrapper: React's events from the menu's portal bubble through it too.
    // biome-ignore lint/a11y/noStaticElementInteractions: it only keeps events from the card
    <span
      className="udc:contents"
      data-row-activate="false"
      onPointerDown={stop}
      onClick={stop}
      onKeyDown={stop}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            data-testid="kanban-card-menu"
            data-part="card-menu-trigger"
            aria-label={t("APP", "KANBAN_CARD_MENU", { name: parts.title })}
            onPointerDown={stop}
            className={cn(
              "udc-lanes-reveal udc:size-6 udc:shrink-0 udc:text-muted-foreground udc:hover:text-foreground",
              corner && "udc:absolute udc:top-1 udc:right-1 udc:bg-surface/90",
            )}
          >
            {parts.icon ?? <MoreHorizontal className="udc:size-4" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          data-testid="kanban-card-menu-content"
          className={cn("udc-kanban-card-menu", parts.className)}
        >
          {parts.items}
          {parts.items !== null && parts.moveTo ? <DropdownMenuSeparator /> : null}
          {parts.moveTo ? (
            <DropdownMenuItem data-testid="kanban-move-to" onSelect={parts.moveTo}>
              <MoveRight />
              {t("APP", "KANBAN_MOVE_TO")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

/** Rendered by the host (`ctx.menu`): tells its card, before paint, not to draw the corner one. */
function PlacedCardMenu({
  parts,
  onPlaced,
}: {
  parts: CardMenuParts;
  onPlaced: (delta: number) => void;
}) {
  useLayoutEffect(() => {
    onPlaced(1);
    return () => onPlaced(-1);
  }, [onPlaced]);
  return <CardMenuButton parts={parts} corner={false} />;
}

/**
 * A card's menu: `inline`, the trigger the host may place in its body (`renderCardBody`'s
 * `ctx.menu`); `corner`, the one the card draws in its top right corner — `null` while the
 * host's is rendered, and while the card is dragged. Both `null` when the card has no menu.
 */
export function useKanbanCardMenu(
  args: CardMenuArgs,
  dragging: boolean,
): { hasMenu: boolean; inline: ReactNode; corner: ReactNode } {
  const parts = useCardMenuParts(args);
  const [placed, setPlaced] = useState(0);
  const onPlaced = useCallback((delta: number) => setPlaced((n) => n + delta), []);
  if (!parts) return { hasMenu: false, inline: null, corner: null };
  return {
    hasMenu: true,
    inline: <PlacedCardMenu parts={parts} onPlaced={onPlaced} />,
    corner: placed > 0 || dragging ? null : <CardMenuButton parts={parts} corner />,
  };
}
