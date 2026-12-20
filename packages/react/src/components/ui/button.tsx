import { Slot } from "radix-ui";
import { type ComponentProps, forwardRef } from "react";
import { cn } from "../../lib/utils.js";

const VARIANTS = {
  primary:
    "udc:bg-primary udc:text-primary-foreground udc:shadow-sm udc:hover:bg-primary/90 udc:disabled:bg-primary/50",
  /*
   * P4: the border's colour is `--udc-button-border` (unset: `border-strong` at 80%), its hover
   * `--udc-button-border-hover` (unset: `border-strong`, a step stronger than either).
   */
  outline:
    "udc:border udc:border-[color:var(--udc-button-border,color-mix(in_oklab,var(--color-border-strong)_80%,transparent))] udc:bg-surface udc:text-foreground udc:shadow-xs udc:hover:bg-hover udc:hover:border-[color:var(--udc-button-border-hover,var(--color-border-strong))]",
  ghost: "udc:text-muted-foreground udc:hover:bg-hover udc:hover:text-foreground",
  subtle: "udc:bg-muted udc:text-foreground udc:hover:bg-selected",
  danger:
    "udc:bg-sem-danger udc:text-white udc:shadow-sm udc:hover:bg-sem-danger/90 udc:disabled:bg-sem-danger/50 udc:dark:text-background",
} as const;

/*
 * Every size with text reads `--udc-button-font-size` (O4), its own size as the fallback: 12 px
 * (`sm`, its 16 px line kept), 13 px (`md`, `lg`). One token for all sizes, the weight stays 500:
 * `[data-part="dialog"] { --udc-button-font-size: 12px }` gives a dialog's buttons 12 / 500.
 * Every size's corners read `--udc-button-radius` (P4), unset `rounded-md`.
 */
const RADIUS = "udc:rounded-[var(--udc-button-radius,calc(var(--radius)*0.75))]";
const SIZES = {
  sm: `udc:h-7 udc:gap-1.5 ${RADIUS} udc:px-2.5 udc:text-[length:var(--udc-button-font-size,0.75rem)] udc:leading-4`,
  md: `udc:h-8 udc:gap-2 ${RADIUS} udc:px-3 udc:text-[length:var(--udc-button-font-size,13px)]`,
  /** 36 px, padding 8 / 16 (O4): a form dialog's buttons beside 36 px fields. */
  lg: `udc:h-9 udc:gap-2 ${RADIUS} udc:px-4 udc:py-2 udc:text-[length:var(--udc-button-font-size,13px)]`,
  icon: `udc:size-8 ${RADIUS}`,
  "icon-sm": `udc:size-7 ${RADIUS}`,
} as const;

export type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  asChild?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "outline", size = "md", asChild, className, type, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      ref={ref}
      type={asChild ? undefined : (type ?? "button")}
      className={cn(
        "udc:inline-flex udc:shrink-0 udc:select-none udc:items-center udc:justify-center udc:whitespace-nowrap udc:font-medium udc:transition-colors",
        "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring udc:focus-visible:ring-offset-1 udc:focus-visible:ring-offset-background",
        "udc:disabled:pointer-events-none udc:disabled:opacity-50 udc:[&_svg]:size-4 udc:[&_svg]:shrink-0",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
});
