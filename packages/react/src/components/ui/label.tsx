import { type ComponentProps, forwardRef } from "react";
import { cn } from "../../lib/utils.js";

export interface LabelProps extends ComponentProps<"label"> {
  /**
   * Draws a `*` after the text in `--udc-required-color` (`--sem-danger`). It is hidden from
   * assistive technology: mark the field itself `required` (or `aria-required`).
   */
  required?: boolean;
}

/**
 * A field's label (O4): 12 px (16 px line), weight `--udc-label-weight` [500], the text colour
 * inherited. Hooks: `data-part="label"`, `label-required` on the `*`.
 */
export const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  { className, required, children, ...props },
  ref,
) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the host passes `htmlFor` or nests the control
    <label
      ref={ref}
      data-part="label"
      className={cn("udc:text-xs udc:font-[number:var(--udc-label-weight,500)]", className)}
      {...props}
    >
      {children}
      {required ? (
        <span
          aria-hidden="true"
          data-part="label-required"
          className="udc:ms-0.5 udc:text-[color:var(--udc-required-color,var(--sem-danger))]"
        >
          *
        </span>
      ) : null}
    </label>
  );
});
