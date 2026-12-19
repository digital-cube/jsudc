import { Popover as P } from "radix-ui";
import { type ComponentProps, createContext, forwardRef, useContext } from "react";
import { UDC_SCOPE_CLASS } from "../../lib/scope.js";
import { useControllable } from "../../lib/useControllable.js";
import { cn } from "../../lib/utils.js";
import { FLOAT_CLASS, FLOAT_EDGE, POPOVER_SHADOW } from "./float.js";

const PopoverCloseContext = createContext<(() => void) | null>(null);

/**
 * Radix `Popover.Root`, controlled or not, that also lets what it holds close it
 * (`usePopoverClose`): a `Command` closes it after a choice.
 */
export function Popover({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: ComponentProps<typeof P.Root>) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  return (
    <PopoverCloseContext.Provider value={() => setOpen(false)}>
      <P.Root open={open} onOpenChange={setOpen} {...props} />
    </PopoverCloseContext.Provider>
  );
}

/** Closes the default kit's `Popover` around the caller; `null` outside one. */
export function usePopoverClose(): (() => void) | null {
  return useContext(PopoverCloseContext);
}

export const PopoverTrigger = P.Trigger;
export const PopoverClose = P.Close;
export const PopoverAnchor = P.Anchor;
export const PopoverContent = forwardRef<HTMLDivElement, ComponentProps<typeof P.Content>>(
  function PopoverContent({ className, align = "start", sideOffset = 6, ...props }, ref) {
    return (
      <P.Portal>
        <P.Content
          ref={ref}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            UDC_SCOPE_CLASS,
            FLOAT_CLASS,
            "udc:z-50 udc:rounded-lg udc:border udc:bg-surface-raised udc:p-3 udc:text-foreground udc:outline-none",
            FLOAT_EDGE,
            POPOVER_SHADOW,
            "udc:data-[state=open]:animate-in",
            className,
          )}
          {...props}
        />
      </P.Portal>
    );
  },
);
