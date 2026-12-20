// The column of unplaced items beside the planner's grid (J8c), outside the frame's sideways
// scroll: the window's items with no value in `row_field` and (`unplaced.undated`) the items
// with no day at all. A source of the planner's drag (its cards) and a target (the whole
// column, through `usePlannerDropTarget`: a drop takes every row value off). Folds to a strip
// with its count. Its cards take the focus one at a time (Up / Down, Home / End). On the layout's
// end (after the grid) or, `side: start`, its start: the fold arrow points to the edge it folds
// to, mirrored in a right-to-left document. In the planner's narrow layout (M10) it stands above
// the grid, full width, and folds to one line. Its head may be the host's (`renderUnplacedHead`),
// beside the library's fold button; `sections: false` draws its two lists as one.
import type { PlannerUnplacedSide } from "@jsudc/core";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { usePlannerDropTarget } from "./dnd.js";
import type { PlannerHostOptions } from "./host.js";
import type { DrawnCard } from "./PlannerParts.js";

export interface PlannerUnplacedColumnProps {
  collection: string;
  /** The side of the layout it is on (`end`: after the grid). */
  side?: PlannerUnplacedSide | undefined;
  label: string;
  folded: boolean;
  onFold: (folded: boolean) => void;
  /** The window's items with no row value. */
  dated: readonly DrawnCard[];
  /** The items with no day (`null`: the list is off). */
  undated: readonly DrawnCard[] | null;
  /** How many items with no day match (the query's total, else the list's length). */
  undatedTotal: number | null;
  undatedError?: Error | null | undefined;
  onRetryUndated?: (() => void) | undefined;
  /** Draws one card (the renderer's: its drag, its menu, its look). */
  card: (item: DrawnCard, tab: boolean) => ReactNode;
  /** `false`: one list, no section titles (`unplaced.sections`). Default `true`. */
  sections?: boolean | undefined;
  /** The host's head (`renderUnplacedHead`), beside the fold button. */
  renderHead?: PlannerHostOptions["renderUnplacedHead"];
  /** The planner's narrow layout: stacked above the grid, folding to one line. */
  narrow?: boolean | undefined;
  /**
   * Where the fold button is (`planner.unplacedFoldButton`): `start` (default), or `end-on-hover`
   * — at the head's end, shown on hover and focus (always on touch, and while folded) — or
   * `end-overlay`, the same out of the flow: over the head's end, taking no room (P7).
   */
  foldButton?: PlannerHostOptions["unplacedFoldButton"];
}

const CARD_SELECTOR = '[data-testid="planner-card"]';

export function PlannerUnplacedColumn(props: PlannerUnplacedColumnProps) {
  const { t } = useI18n();
  const drop = usePlannerDropTarget({ collection: props.collection });
  const undatedCount = props.undated ? (props.undatedTotal ?? props.undated.length) : 0;
  const count = props.dated.length + undatedCount;
  const all = [...props.dated, ...(props.undated ?? [])].filter((c) => !c.preview);
  const [focusId, setFocusId] = useState<string | null>(null);
  const tabId = all.some((c) => c.id === focusId) ? focusId : (all[0]?.id ?? null);

  // Up / Down (Home / End) between the column's cards: one tab stop, as the grid.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const target = e.target as HTMLElement;
    if (!target.matches(CARD_SELECTOR)) return;
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>(CARD_SELECTOR)];
    const i = cards.indexOf(target);
    const next =
      e.key === "Home"
        ? cards[0]
        : e.key === "End"
          ? cards[cards.length - 1]
          : cards[i + (e.key === "ArrowDown" ? 1 : -1)];
    e.preventDefault();
    if (!next) return;
    setFocusId(next.getAttribute("data-id"));
    next.focus();
  };

  // Towards the edge it folds to (folded: the way it unfolds). `start` is the left in a
  // left-to-right document; the CSS mirrors the arrow in a right-to-left one. Stacked above the
  // grid (narrow), it folds upwards.
  const start = props.side === "start";
  const Chevron = props.narrow
    ? props.folded
      ? ChevronDown
      : ChevronUp
    : props.folded !== start
      ? ChevronLeft
      : ChevronRight;
  const hostHead = props.renderHead?.({
    count,
    folded: props.folded,
    label: props.label,
    narrow: props.narrow === true,
  });
  const ownHead = props.renderHead !== undefined;
  // Folded, the button stays first (the strip's arrow, the line's start).
  const atEnd =
    (props.foldButton === "end-on-hover" || props.foldButton === "end-overlay") && !props.folded;
  const overlay = atEnd && props.foldButton === "end-overlay";
  const chevron = (
    <Chevron aria-hidden className="udc-planner-group-chevron udc-planner-unplaced-chevron" />
  );
  const toggle = (
    <button
      type="button"
      data-testid="planner-unplaced-toggle"
      aria-expanded={!props.folded}
      aria-label={t("APP", props.folded ? "PLANNER_UNFOLD" : "PLANNER_FOLD", {
        name: props.label,
      })}
      className={cn(
        "udc-planner-unplaced-toggle",
        atEnd && (ownHead ? "udc-planner-reveal" : "udc-planner-reveal-host"),
      )}
      onClick={() => props.onFold(!props.folded)}
    >
      {atEnd ? null : chevron}
      {ownHead ? null : (
        <>
          <span className="udc-planner-unplaced-label">{props.label}</span>
          <span className="udc-planner-unplaced-count" data-testid="planner-unplaced-count">
            {count}
          </span>
        </>
      )}
      {atEnd && !ownHead ? (
        <span
          className="udc-planner-unplaced-chevron-end udc-planner-reveal"
          data-testid="planner-unplaced-fold"
        >
          {chevron}
        </span>
      ) : null}
      {atEnd && ownHead ? chevron : null}
    </button>
  );
  const head = ownHead ? (
    // The library's fold button, then the host's content (which may hold controls of its own:
    // it is not inside the button); `end-on-hover`, the content then the button.
    <div
      className={cn("udc-planner-unplaced-head", atEnd && "udc-planner-reveal-host")}
      data-testid="planner-unplaced-head"
    >
      {atEnd ? null : toggle}
      <div className="udc-planner-unplaced-head-content" data-testid="planner-unplaced-head-host">
        {hostHead}
      </div>
      {atEnd ? toggle : null}
    </div>
  ) : (
    toggle
  );
  const tabCard = (c: DrawnCard) => props.card(c, c.id === tabId);

  return (
    <section
      {...drop.props}
      data-testid="planner-unplaced"
      data-folded={props.folded || undefined}
      data-side={start ? "start" : "end"}
      data-own-head={ownHead || undefined}
      data-fold-button={atEnd ? "end" : undefined}
      data-fold-overlay={overlay || undefined}
      data-drop-over={drop.allowed || undefined}
      data-drop-refused={drop.refused || undefined}
      data-dragging={drop.dragging || undefined}
      aria-label={props.label}
      className="udc-planner-unplaced"
    >
      {head}
      {props.folded ? null : (
        // biome-ignore lint/a11y/noStaticElementInteractions: the arrows move between its cards
        <div
          className="udc-planner-unplaced-body"
          data-testid="planner-unplaced-body"
          onKeyDown={onKeyDown}
          onFocus={(e) => {
            const target = e.target as HTMLElement;
            // A card, or its host controls (`renderCardActions`): that card is the tab stop.
            const at = target.matches(CARD_SELECTOR)
              ? target
              : target.closest('[data-testid="planner-card-actions"]');
            const id = at?.getAttribute("data-id");
            if (id) setFocusId(id);
          }}
        >
          {props.sections === false ? (
            // One list: the window's items, then those with no day, in that order; no titles.
            <UnplacedList
              testId="planner-unplaced-list"
              title={null}
              cards={props.undated ? [...props.dated, ...props.undated] : props.dated}
              card={tabCard}
              error={props.undatedError}
              onRetry={props.onRetryUndated}
              keepCards
            />
          ) : (
            <>
              <UnplacedList
                testId="planner-unplaced-dated"
                title={props.undated ? t("APP", "PLANNER_UNPLACED_DATED") : null}
                cards={props.dated}
                card={tabCard}
              />
              {props.undated ? (
                <UnplacedList
                  testId="planner-unplaced-undated"
                  title={t("APP", "PLANNER_UNPLACED_UNDATED")}
                  count={undatedCount}
                  cards={props.undated}
                  card={tabCard}
                  error={props.undatedError}
                  onRetry={props.onRetryUndated}
                />
              ) : null}
            </>
          )}
          {drop.dragging ? (
            <p className="udc-planner-unplaced-hint" data-testid="planner-unplaced-hint">
              {t("APP", "PLANNER_UNPLACED_DROP")}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

function UnplacedList({
  testId,
  title,
  count,
  cards,
  card,
  error,
  onRetry,
  keepCards = false,
}: {
  testId: string;
  title: string | null;
  count?: number;
  cards: readonly DrawnCard[];
  card: (c: DrawnCard) => ReactNode;
  error?: Error | null | undefined;
  onRetry?: (() => void) | undefined;
  /** One list of both: its cards stay drawn above the second list's error. */
  keepCards?: boolean;
}) {
  const { t } = useI18n();
  const alert = error ? (
    <p className="udc-planner-unplaced-empty" role="alert">
      {error.message}{" "}
      {onRetry ? (
        <button type="button" className="udc:underline" onClick={onRetry}>
          {t("APP", "PLANNER_RETRY")}
        </button>
      ) : null}
    </p>
  ) : null;
  const list = (
    <ul className="udc-planner-unplaced-cards">
      {cards.map((c) => (
        <li key={`${c.id}${c.preview ? ":preview" : ""}`}>{card(c)}</li>
      ))}
    </ul>
  );
  return (
    <div data-testid={testId} className="udc-planner-unplaced-list">
      {title ? (
        <h3 className="udc-planner-unplaced-title">
          <span>{title}</span>
          {count !== undefined ? <span className="udc-planner-unplaced-count">{count}</span> : null}
        </h3>
      ) : null}
      {alert && keepCards && cards.length > 0 ? (
        <>
          {list}
          {alert}
        </>
      ) : alert ? (
        alert
      ) : cards.length === 0 ? (
        <p className="udc-planner-unplaced-empty">{t("APP", "PLANNER_UNPLACED_EMPTY")}</p>
      ) : (
        list
      )}
    </div>
  );
}
