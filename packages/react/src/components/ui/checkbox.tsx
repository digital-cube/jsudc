import { Check, Minus } from "lucide-react";
import { Checkbox as C } from "radix-ui";
import { type ComponentProps, forwardRef } from "react";
import { cn } from "../../lib/utils.js";

export type CheckboxProps = ComponentProps<typeof C.Root> & {
  /** (P5) The mixed state, drawn over `checked` (`UiCheckboxProps.indeterminate`). */
  indeterminate?: boolean;
};

/**
 * The kit's checkbox (Radix): 16 px, its corners `--udc-checkbox-radius` (P5, unset
 * `rounded-sm`). `checked="indeterminate"` or `indeterminate` draws the mixed state.
 */
export const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(function Checkbox(
  { className, indeterminate, checked, ...props },
  ref,
) {
  const state = indeterminate ? "indeterminate" : checked;
  return (
    <C.Root
      ref={ref}
      className={cn(
        "udc:peer udc:grid udc:size-4 udc:shrink-0 udc:place-items-center udc:rounded-[var(--udc-checkbox-radius,calc(var(--radius)*0.5))] udc:border udc:border-border-strong udc:bg-surface udc:shadow-xs udc:transition-colors",
        "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:ring-offset-1 udc:focus-visible:ring-offset-background",
        "udc:data-[state=checked]:border-primary udc:data-[state=checked]:bg-primary udc:data-[state=checked]:text-primary-foreground",
        "udc:data-[state=indeterminate]:border-primary udc:data-[state=indeterminate]:bg-primary udc:data-[state=indeterminate]:text-primary-foreground",
        className,
      )}
      {...(state === undefined ? {} : { checked: state })}
      {...props}
    >
      <C.Indicator>
        {state === "indeterminate" ? (
          <Minus className="udc:size-3" strokeWidth={3} />
        ) : (
          <Check className="udc:size-3" strokeWidth={3} />
        )}
      </C.Indicator>
    </C.Root>
  );
});
