import { HoverCard as H } from "radix-ui";
import {
  type ComponentProps,
  createContext,
  type FocusEvent,
  forwardRef,
  type ReactNode,
  useContext,
  useId,
} from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { useControllable } from "../../lib/useControllable.js";
import { cn } from "../../lib/utils.js";
import { FLOAT_CLASS, FLOAT_EDGE, POPOVER_SHADOW } from "./float.js";

/** The default rest on the trigger before the card opens, ms. */
export const HOVER_CARD_OPEN_DELAY = 200;
/** The default wait after the pointer leaves the trigger and the card, ms. */
export const HOVER_CARD_CLOSE_DELAY = 300;

interface HoverCardState {
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
}

const HoverCardContext = createContext<HoverCardState | null>(null);

export interface HoverCardProps {
  /** Controlled open state; leave it out to let the card open and close by itself. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The rest on the trigger before the card opens, ms (default 200). */
  openDelay?: number;
  /** How long the card stays after the pointer leaves the trigger and the card, ms (default 300). */
  closeDelay?: number;
  children?: ReactNode;
}

/**
 * A card of extra detail on a trigger: it opens after a rest of the pointer (`openDelay`) or at
 * once when the trigger takes the keyboard focus (`:focus-visible`), stays while the pointer is on
 * the trigger or the card, and closes `closeDelay` after it left both, on blur and on Escape.
 * Radix `HoverCard` underneath. Web only.
 */
export function HoverCard({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  openDelay = HOVER_CARD_OPEN_DELAY,
  closeDelay = HOVER_CARD_CLOSE_DELAY,
  children,
}: HoverCardProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const contentId = useId();
  return (
    <HoverCardContext.Provider value={{ open, setOpen, contentId }}>
      <H.Root open={open} onOpenChange={setOpen} openDelay={openDelay} closeDelay={closeDelay}>
        {children}
      </H.Root>
    </HoverCardContext.Provider>
  );
}

/** Whether the focus came from the keyboard; a browser without `:focus-visible` says yes. */
function focusVisible(el: Element): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

export type HoverCardTriggerProps = ComponentProps<typeof H.Trigger>;

/**
 * The element the card belongs to. Without `asChild` it is a focusable `<span tabindex="0">`;
 * with `asChild` it merges into its single child (a link, a `tabindex="0"` element), which must
 * be focusable for the keyboard to reach the card.
 */
export const HoverCardTrigger = forwardRef<HTMLElement, HoverCardTriggerProps>(
  function HoverCardTrigger({ asChild, children, className, onFocus, ...props }, ref) {
    const ctx = useContext(HoverCardContext);
    const handleFocus = (e: FocusEvent<HTMLElement>) => {
      onFocus?.(e as FocusEvent<HTMLAnchorElement>);
      if (e.defaultPrevented || !ctx || !focusVisible(e.currentTarget)) return;
      // The keyboard does not rest: open now, and skip the delayed open Radix would schedule.
      e.preventDefault();
      ctx.setOpen(true);
    };
    const describedBy = ctx?.open ? ctx.contentId : undefined;
    return (
      <H.Trigger
        // A Radix trigger is typed as an anchor; the element here may be anything focusable.
        ref={ref as never}
        asChild
        aria-describedby={describedBy}
        onFocus={handleFocus}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <span
            // biome-ignore lint/a11y/noNoninteractiveTabindex: the card's trigger must take the keyboard focus to open it
            tabIndex={0}
            className={cn(
              "udc:cursor-default udc:rounded-sm udc:underline udc:decoration-dotted udc:underline-offset-2",
              "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
              className,
            )}
          >
            {children}
          </span>
        )}
      </H.Trigger>
    );
  },
);

export type HoverCardContentProps = ComponentProps<typeof H.Content>;

/** The card, portalled, with the kit's raised surface, border and shadow. */
export const HoverCardContent = forwardRef<HTMLDivElement, HoverCardContentProps>(
  function HoverCardContent({ className, align = "center", sideOffset = 6, id, ...props }, ref) {
    const ctx = useContext(HoverCardContext);
    return (
      <H.Portal>
        <H.Content
          ref={ref}
          id={id ?? ctx?.contentId}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            UDC_SCOPE_CLASS,
            FLOAT_CLASS,
            "udc:z-50 udc:w-72 udc:rounded-lg udc:border udc:bg-surface-raised udc:p-3 udc:text-[13px] udc:text-foreground udc:outline-none",
            FLOAT_EDGE,
            POPOVER_SHADOW,
            "udc:data-[state=open]:animate-in",
            className,
          )}
          {...props}
        />
      </H.Portal>
    );
  },
);
