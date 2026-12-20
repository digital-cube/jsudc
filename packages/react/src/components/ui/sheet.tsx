import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import {
  type ComponentProps,
  createContext,
  forwardRef,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { cn } from "../../lib/utils.js";
import { CLOSE_BUTTON, CLOSE_ICON } from "./close.js";

/**
 * A modal panel at the side of the window, on Radix `Dialog`: controlled (`open` /
 * `onOpenChange`) or not (`defaultOpen`), exactly as `Dialog`.
 */
export const Sheet = D.Root;
export const SheetTrigger = D.Trigger;
export const SheetClose = D.Close;

/** The edge the panel stands at; in a right-to-left document the logical end / start. */
export type SheetSide = "right" | "left";

export interface SheetContentProps extends ComponentProps<typeof D.Content> {
  /** `"right"` (default) or `"left"`; mirrored under `dir="rtl"`. */
  side?: SheetSide;
  /** The × button at the top corner; default `true`. */
  showCloseButton?: boolean;
  /** The × button's accessible name; default "Close". */
  closeLabel?: string;
  /** Classes for the dimmed overlay behind the panel. */
  overlayClassName?: string;
}

/**
 * Remembers the element that had the focus when the panel opened. Its layout effect runs before
 * the focus scope's (passive) auto-focus moves the focus into the panel.
 */
function FocusOrigin({ origin }: { origin: { current: HTMLElement | null } }) {
  useLayoutEffect(() => {
    const el = document.activeElement;
    origin.current = el instanceof HTMLElement && el !== document.body ? el : null;
  }, [origin]);
  return null;
}

/*
 * P12 (TCK9T9HH2F, after 0.23.0): the panel's width under 640 px (`--udc-sheet-width-narrow`),
 * the header's and the body's insets, the header's line and the room between its parts, the
 * title's size and line, and where the × stands (`--udc-sheet-close-inset`; its look is the
 * shared `--udc-close-*`, close.ts). Each falls back to 0.23.0's measure; tokens.css ("Sheet
 * tokens") has the list.
 */

/**
 * The × at the top end: its ICON `--udc-sheet-close-inset` from the panel's top and end edges
 * (18 px, the 24 px button 14 px from them), whatever `--udc-close-padding` is around it.
 */
const SHEET_CLOSE_AT =
  "udc:absolute udc:top-[calc(var(--udc-sheet-close-inset,1.125rem)-var(--udc-close-padding,0.25rem))] udc:end-[calc(var(--udc-sheet-close-inset,1.125rem)-var(--udc-close-padding,0.25rem))]";

/** Whether a `SheetDescription` is mounted: the panel is described by it only then. */
const DescriptionContext = createContext<((on: boolean) => void) | null>(null);

/**
 * The panel: portalled over a dimmed overlay, the window's height, `--udc-sheet-width` wide
 * (`min(44rem, 100vw)`) and, under 640px, `--udc-sheet-width-narrow` (the whole width). Focus trapped and given back to the
 * trigger (or, opened by state, to what had it before), Escape and a click on the overlay close it, the page's scroll locked, named by its
 * `SheetTitle`. Children: `SheetHeader`, `SheetBody`, `SheetFooter`.
 */
export const SheetContent = forwardRef<HTMLDivElement, SheetContentProps>(function SheetContent(
  {
    side = "right",
    showCloseButton = true,
    closeLabel = "Close",
    overlayClassName,
    className,
    children,
    onCloseAutoFocus,
    ...props
  },
  ref,
) {
  const [described, setDescribed] = useState(false);
  const origin = useRef<HTMLElement | null>(null);
  // Radix gives the focus back to a `SheetTrigger` only. A sheet opened by state (a row, a
  // shortcut) gives it back to whatever had it when it opened, unless the host prevents it.
  const handleCloseAutoFocus = (e: Event) => {
    onCloseAutoFocus?.(e);
    const el = origin.current;
    origin.current = null;
    if (e.defaultPrevented || !el?.isConnected) return;
    e.preventDefault();
    el.focus({ preventScroll: true });
  };
  return (
    <D.Portal>
      <D.Overlay
        data-part="sheet-overlay"
        className={cn(
          UDC_SCOPE_CLASS,
          "udc-sheet-overlay udc:fixed udc:inset-0 udc:z-50",
          overlayClassName,
        )}
      />
      <D.Content
        ref={ref}
        data-part="sheet"
        data-side={side}
        className={cn(
          UDC_SCOPE_CLASS,
          "udc-sheet udc:fixed udc:top-0 udc:z-50 udc:flex udc:h-dvh udc:max-w-full udc:flex-col udc:text-foreground udc:outline-none",
          "udc:w-[var(--udc-sheet-width,min(44rem,100vw))] udc:max-sm:w-[var(--udc-sheet-width-narrow,100%)]",
          side === "left" ? "udc:start-0" : "udc:end-0",
          className,
        )}
        // Without a SheetDescription the panel is not described (and Radix does not warn).
        {...(described ? {} : { "aria-describedby": undefined })}
        {...props}
        onCloseAutoFocus={handleCloseAutoFocus}
      >
        <FocusOrigin origin={origin} />
        <DescriptionContext.Provider value={setDescribed}>{children}</DescriptionContext.Provider>
        {showCloseButton ? (
          <D.Close
            aria-label={closeLabel}
            data-part="sheet-close"
            className={cn(SHEET_CLOSE_AT, CLOSE_BUTTON)}
          >
            <X className={CLOSE_ICON} />
          </D.Close>
        ) : null}
      </D.Content>
    </D.Portal>
  );
});

/**
 * The fixed top of the panel: `SheetTitle`, `SheetDescription`, the host's own controls.
 * `--udc-sheet-header-padding` (a `padding` value; unset 16 px above and under, 20 px at the
 * start and 48 px at the end for the ×, mirrored under `dir="rtl"`), `--udc-sheet-header-border`
 * (the line under it, a `border-bottom` value; `none` for none), `--udc-sheet-header-gap` (between
 * its parts, 4 px).
 */
export function SheetHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-part="sheet-header"
      className={cn(
        "udc:flex udc:shrink-0 udc:flex-col udc:gap-[var(--udc-sheet-header-gap,0.25rem)]",
        "udc:[border-bottom:var(--udc-sheet-header-border,1px_solid_var(--border))]",
        "udc:p-[var(--udc-sheet-header-padding,1rem_3rem_1rem_1.25rem)] udc:rtl:p-[var(--udc-sheet-header-padding,1rem_1.25rem_1rem_3rem)]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The panel's heading; it names the dialog (`aria-labelledby`). `--udc-sheet-title-size` (15 px)
 * and `--udc-sheet-title-line-height` (unset, no fallback on purpose: the line is inherited, as
 * in 0.23.0).
 */
export const SheetTitle = forwardRef<HTMLHeadingElement, ComponentProps<typeof D.Title>>(
  function SheetTitle({ className, ...props }, ref) {
    return (
      <D.Title
        ref={ref}
        data-part="sheet-title"
        className={cn(
          "udc:text-[length:var(--udc-sheet-title-size,15px)] udc:font-semibold udc:tracking-tight udc:leading-[var(--udc-sheet-title-line-height)]",
          className,
        )}
        {...props}
      />
    );
  },
);

/** A line under the title; it describes the dialog (`aria-describedby`). */
export const SheetDescription = forwardRef<
  HTMLParagraphElement,
  ComponentProps<typeof D.Description>
>(function SheetDescription({ className, ...props }, ref) {
  const register = useContext(DescriptionContext);
  useLayoutEffect(() => {
    register?.(true);
    return () => register?.(false);
  }, [register]);
  return (
    <D.Description
      ref={ref}
      data-part="sheet-description"
      className={cn("udc:text-[13px] udc:text-muted-foreground", className)}
      {...props}
    />
  );
});

/**
 * The middle of the panel: it takes the room left and scrolls between header and footer.
 * `--udc-sheet-body-padding`, a `padding` value [16 px 20 px].
 */
export function SheetBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-part="sheet-body"
      className={cn(
        "udc-scroll-thin udc:min-h-0 udc:flex-1 udc:overflow-y-auto udc:overscroll-contain udc:p-[var(--udc-sheet-body-padding,1rem_1.25rem)]",
        className,
      )}
      {...props}
    />
  );
}

/** The fixed bottom of the panel: the button row. */
export function SheetFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-part="sheet-footer"
      className={cn(
        "udc:flex udc:shrink-0 udc:items-center udc:justify-end udc:gap-2 udc:border-t udc:border-border udc:bg-muted/50 udc:px-5 udc:pt-3 udc:pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        className,
      )}
      {...props}
    />
  );
}
