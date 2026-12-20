import { ChevronRight } from "lucide-react";
import { DropdownMenu as M } from "radix-ui";
import { type ComponentProps, forwardRef } from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { cn } from "../../lib/utils.js";
import { FLOAT_CLASS, FLOAT_EDGE, MENU_SHADOW } from "./float.js";

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

/**
 * P14: the menu's least width and its corners — `--udc-menu-min-width` (else 12rem, the
 * submenu's 10rem) and `--udc-menu-radius` (else `rounded-lg`, `var(--radius)`). Set on the
 * content element (its className) or on :root: the content is portalled to `<body>`, so a value
 * on an ancestor of the trigger does not reach it.
 */
const MENU_MIN_W = "udc:min-w-[var(--udc-menu-min-width,12rem)]";
const SUB_MENU_MIN_W = "udc:min-w-[var(--udc-menu-min-width,10rem)]";
const MENU_RADIUS = "udc:rounded-[var(--udc-menu-radius,var(--radius))]";
/** An item's corners follow the menu's: three quarters of them (unset: `rounded-md`). */
const ITEM_RADIUS = "udc:rounded-[calc(var(--udc-menu-radius,var(--radius))*0.75)]";

export const DropdownMenuContent = forwardRef<HTMLDivElement, ComponentProps<typeof M.Content>>(
  function DropdownMenuContent({ className, align = "end", sideOffset = 4, ...props }, ref) {
    return (
      <M.Portal>
        <M.Content
          ref={ref}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            UDC_SCOPE_CLASS,
            FLOAT_CLASS,
            MENU_MIN_W,
            MENU_RADIUS,
            "udc:z-50 udc:border udc:bg-surface-raised udc:p-1 udc:text-foreground udc:outline-none",
            FLOAT_EDGE,
            MENU_SHADOW,
            "udc:data-[state=open]:animate-in",
            className,
          )}
          {...props}
        />
      </M.Portal>
    );
  },
);

export const DropdownMenuItem = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof M.Item> & { tone?: "default" | "danger" }
>(function DropdownMenuItem({ className, tone = "default", ...props }, ref) {
  return (
    <M.Item
      ref={ref}
      className={cn(
        "udc:flex udc:h-8 udc:cursor-default udc:select-none udc:items-center udc:gap-2 udc:px-2 udc:text-[13px] udc:outline-none udc:[&_svg]:size-4 udc:[&_svg]:shrink-0",
        ITEM_RADIUS,
        tone === "danger"
          ? "udc:text-sem-danger udc:data-[highlighted]:bg-sem-danger-bg"
          : "udc:data-[highlighted]:bg-hover udc:[&_svg]:text-muted-foreground",
        "udc:data-[disabled]:pointer-events-none udc:data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    />
  );
});

export function DropdownMenuSeparator({ className }: { className?: string }) {
  return <M.Separator className={cn("udc:my-1 udc:h-px udc:bg-border", className)} />;
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof M.Label>) {
  return (
    <M.Label
      className={cn(
        "udc:px-2 udc:pt-1.5 udc:pb-1 udc:text-[11px] udc:font-medium udc:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** The look every row of the menu shares: an item, a sub trigger, a radio item. */
const ROW =
  "udc:flex udc:h-8 udc:cursor-default udc:select-none udc:items-center udc:gap-2 udc:px-2 udc:text-[13px] udc:outline-none udc:[&_svg]:size-4 udc:[&_svg]:shrink-0 udc:data-[highlighted]:bg-hover udc:[&_svg]:text-muted-foreground udc:data-[disabled]:pointer-events-none udc:data-[disabled]:opacity-50 udc:rounded-[calc(var(--udc-menu-radius,var(--radius))*0.75)]";

/** A submenu: a `DropdownMenuSubTrigger` and its `DropdownMenuSubContent` (M1, 0.21.0). */
export const DropdownMenuSub = M.Sub;

/** The row that opens a submenu (on hover, ArrowRight or Enter), with a chevron at its end. */
export const DropdownMenuSubTrigger = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof M.SubTrigger>
>(function DropdownMenuSubTrigger({ className, children, ...props }, ref) {
  return (
    <M.SubTrigger
      ref={ref}
      className={cn(ROW, "udc:data-[state=open]:bg-hover", className)}
      {...props}
    >
      {children}
      <ChevronRight aria-hidden data-part="sub-chevron" className="udc:ml-auto" />
    </M.SubTrigger>
  );
});

/** A submenu's items, beside its trigger; styled like `DropdownMenuContent`. */
export const DropdownMenuSubContent = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof M.SubContent>
>(function DropdownMenuSubContent({ className, sideOffset = 4, ...props }, ref) {
  return (
    <M.Portal>
      <M.SubContent
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          UDC_SCOPE_CLASS,
          FLOAT_CLASS,
          SUB_MENU_MIN_W,
          MENU_RADIUS,
          "udc:z-50 udc:border udc:bg-surface-raised udc:p-1 udc:text-foreground udc:outline-none",
          FLOAT_EDGE,
          MENU_SHADOW,
          "udc:data-[state=open]:animate-in",
          className,
        )}
        {...props}
      />
    </M.Portal>
  );
});

/** One choice among its `DropdownMenuRadioItem`s: `value` and `onValueChange`. */
export const DropdownMenuRadioGroup = M.RadioGroup;

/** A choice of a `DropdownMenuRadioGroup`: a dot marks the chosen one (`aria-checked`). */
export const DropdownMenuRadioItem = forwardRef<HTMLDivElement, ComponentProps<typeof M.RadioItem>>(
  function DropdownMenuRadioItem({ className, children, ...props }, ref) {
    return (
      <M.RadioItem ref={ref} className={cn(ROW, "udc:relative udc:pl-7", className)} {...props}>
        <span className="udc:absolute udc:left-2 udc:flex udc:size-4 udc:items-center udc:justify-center">
          <M.ItemIndicator>
            <span
              aria-hidden
              data-part="radio-mark"
              className="udc:block udc:size-2 udc:rounded-full udc:bg-current"
            />
          </M.ItemIndicator>
        </span>
        {children}
      </M.RadioItem>
    );
  },
);
