import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { type ComponentProps, forwardRef, type ReactNode } from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { cn } from "../../lib/utils.js";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

/*
 * Dialog tokens (O4): CSS variables a host sets (on :root / .dark, or on one panel through its
 * className / style) to give the kit's dialog a design's measures. Each is read with 0.22.0's
 * value as its fallback, so nothing changes until one is set; the list with the defaults is in
 * tokens.css ("Dialog tokens") and the README.
 *
 * The insets: `--udc-dialog-padding` is the panel's inset — the sides of the header, the body
 * and the footer, the room above the title and under the last part — and `--udc-dialog-gap`
 * the room under the header and under the body. Unset, each place keeps its own 0.22.0 value
 * (20 px sides, 16 px above the title, 12 px under the header, 16 px under the body, the footer
 * band 12 px above and under its buttons).
 */

/** The panel's max width (a `className` such as `max-w-lg` still wins): 448 px. */
const DIALOG_WIDTH = "udc:max-w-[var(--udc-dialog-width,28rem)]";
/** `none` is a valid value: the shadow is the whole `box-shadow`, no ring shares it. */
const DIALOG_SHADOW = cn(
  "udc:[box-shadow:var(--udc-dialog-shadow,0_25px_50px_-12px_oklab(0_0_0/0.15))]",
  "udc:dark:[box-shadow:var(--udc-dialog-shadow,0_25px_50px_-12px_oklab(0_0_0/0.5))]",
);
const DIALOG_OVERLAY = cn(
  "udc:bg-[color:var(--udc-dialog-overlay,oklab(0_0_0/0.35))]",
  "udc:dark:bg-[color:var(--udc-dialog-overlay,oklab(0_0_0/0.55))]",
);
/** The sides of the header, the body and the footer. */
const PAD_X = "udc:px-[var(--udc-dialog-padding,1.25rem)]";

/**
 * The close button (24 px, its 16 px icon inside a 4 px padding) stands in the header's row; its
 * margins move it so the ICON is `--udc-dialog-close-inset` from the panel's top and end, inside
 * the border. Unset, the margins are 0.22.0's (0 and -6 px): the icon 20 px from the top and
 * 18 px from the end, wherever `--udc-dialog-padding` puts the header.
 */
const CLOSE_INSET = cn(
  "udc:mt-[calc(var(--udc-dialog-close-inset,calc(var(--udc-dialog-padding,1rem)+0.25rem))-var(--udc-dialog-padding,1rem)-0.25rem)]",
  "udc:mr-[calc(var(--udc-dialog-close-inset,calc(var(--udc-dialog-padding,1.25rem)-0.125rem))-var(--udc-dialog-padding,1.25rem)-0.25rem)]",
);

/**
 * A centred Radix dialog over a dimmed backdrop, with a title row (an optional `description`
 * under the title) and a close button. Hooks: `data-part="dialog"` on the panel,
 * `dialog-overlay`, `dialog-header`, `dialog-title`, `dialog-description`, `dialog-close`,
 * `dialog-body`, `dialog-footer`.
 */
export const DialogContent = forwardRef<
  HTMLDivElement,
  // The HTML `title` attribute is dropped: here it is the heading, any node.
  Omit<ComponentProps<typeof D.Content>, "title"> & {
    title: ReactNode;
    description?: ReactNode;
    /** Classes for the dimmed overlay, a sibling of the panel: e.g. one setting `--udc-dialog-overlay`. */
    overlayClassName?: string;
  }
>(function DialogContent(
  { className, overlayClassName, title, description, children, ...props },
  ref,
) {
  return (
    <D.Portal>
      <D.Overlay
        data-part="dialog-overlay"
        className={cn(
          UDC_SCOPE_CLASS,
          "udc:fixed udc:inset-0 udc:z-50 udc:data-[state=open]:animate-[overlay-in_140ms_ease-out]",
          DIALOG_OVERLAY,
          overlayClassName,
        )}
      />
      <D.Content
        ref={ref}
        data-part="dialog"
        className={cn(
          UDC_SCOPE_CLASS,
          "udc:fixed udc:top-[12vh] udc:left-1/2 udc:z-50 udc:flex udc:max-h-[80vh] udc:w-[calc(100vw-2rem)] udc:-translate-x-1/2 udc:flex-col udc:border udc:border-border udc:bg-surface-raised udc:text-foreground udc:outline-none",
          DIALOG_WIDTH,
          // The corners, `rounded-xl` while unset; the footer's bottom ones follow.
          "udc:rounded-[var(--udc-dialog-radius,calc(var(--radius)*1.5))]",
          DIALOG_SHADOW,
          "udc:data-[state=open]:animate-in",
          className,
        )}
        {...(description ? {} : { "aria-describedby": undefined })}
        {...props}
      >
        <div
          data-part="dialog-header"
          className={cn(
            "udc:flex udc:items-start udc:gap-3",
            PAD_X,
            "udc:pt-[var(--udc-dialog-padding,1rem)] udc:pb-[var(--udc-dialog-gap,0.75rem)]",
          )}
        >
          <div className="udc:min-w-0 udc:flex-1">
            <D.Title
              data-part="dialog-title"
              className="udc:text-[length:var(--udc-dialog-title-size,15px)] udc:font-[number:var(--udc-dialog-title-weight,600)] udc:tracking-tight"
            >
              {title}
            </D.Title>
            {description ? (
              <D.Description
                data-part="dialog-description"
                className="udc:mt-1 udc:text-[length:var(--udc-dialog-description-size,13px)] udc:text-muted-foreground"
              >
                {description}
              </D.Description>
            ) : null}
          </div>
          <D.Close
            aria-label="Close"
            data-part="dialog-close"
            className={cn(
              CLOSE_INSET,
              "udc:rounded-md udc:p-1 udc:text-muted-foreground udc:outline-none udc:hover:bg-hover udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
            )}
          >
            <X className="udc:size-4" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
});

/**
 * The scrolling middle of a dialog: `--udc-dialog-gap` under it, or `--udc-dialog-padding` when
 * it is the panel's last part (no footer) — 16 px either way while unset.
 */
export function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-part="dialog-body"
      className={cn(
        "udc-scroll-thin udc:min-h-0 udc:overflow-y-auto",
        PAD_X,
        "udc:pb-[var(--udc-dialog-gap,1rem)] udc:last:pb-[var(--udc-dialog-padding,1rem)]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The button row at the bottom of a dialog: a band (`--udc-dialog-footer-bg`) under a line
 * (`--udc-dialog-footer-border`), `--udc-dialog-footer-inset` above its buttons. A plain
 * footer: `transparent`, `none` and `0`.
 */
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-part="dialog-footer"
      className={cn(
        "udc:flex udc:items-center udc:justify-end udc:gap-2",
        "udc:rounded-b-[var(--udc-dialog-radius,calc(var(--radius)*1.5))]",
        "udc:[border-top:var(--udc-dialog-footer-border,1px_solid_var(--border))]",
        "udc:bg-[color:var(--udc-dialog-footer-bg,color-mix(in_oklab,var(--muted)_50%,transparent))]",
        PAD_X,
        "udc:pt-[var(--udc-dialog-footer-inset,0.75rem)] udc:pb-[var(--udc-dialog-padding,0.75rem)]",
        className,
      )}
      {...props}
    />
  );
}
