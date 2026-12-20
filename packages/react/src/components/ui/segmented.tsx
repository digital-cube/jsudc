import { ToggleGroup } from "radix-ui";
import { cn } from "../../lib/utils.js";
import type { SegmentedOption } from "../../ui-kit/types.js";
import { Tip } from "./tooltip.js";

export type { SegmentedOption };

// The group's look (M5): stable hooks and tokens, each read with today's value as its
// fallback, so nothing changes until a host sets one (tokens.css lists them under
// "Segmented tokens"). The border takes no room from the items: the group's height is the
// item's height + its 2 px padding + twice the border width. Every class is written out
// whole: Tailwind finds them by reading this file, an interpolated one would emit nothing.

/** The group: `data-part="segmented"`. */
export const SEGMENTED_ROOT = [
  "udc:h-[calc(var(--udc-segmented-item-height,1.75rem)+0.25rem+2*var(--udc-segmented-border-width,0px))]",
  "udc:inline-flex udc:items-center udc:gap-[var(--udc-segmented-gap,0.125rem)] udc:p-0.5 udc:border-solid",
  "udc:border-[length:var(--udc-segmented-border-width,0px)]",
  "udc:border-[color:var(--udc-segmented-border,var(--border))]",
  "udc:rounded-[var(--udc-segmented-radius,calc(var(--radius)*0.75))]",
  "udc:bg-[color:var(--udc-segmented-bg,var(--muted))]",
].join(" ");

/** Each option: `data-part="segmented-item"`, `data-state="on" | "off"` (Radix). */
export const SEGMENTED_ITEM = [
  "udc:inline-flex udc:h-[var(--udc-segmented-item-height,1.75rem)] udc:items-center udc:gap-[var(--udc-segmented-item-gap,0.375rem)] udc:px-[var(--udc-segmented-item-px,0.625rem)] udc:text-xs udc:transition-colors",
  "udc:rounded-[var(--udc-segmented-item-radius,calc(var(--radius)*0.625))]",
  "udc:font-[number:var(--udc-segmented-weight,500)] udc:text-[color:var(--udc-segmented-fg,var(--muted-foreground))]",
  "udc:hover:text-foreground udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
  "udc:data-[state=on]:bg-[color:var(--udc-segmented-on-bg,var(--surface))]",
  "udc:data-[state=on]:text-[color:var(--udc-segmented-on-fg,var(--foreground))]",
  "udc:data-[state=on]:font-[number:var(--udc-segmented-on-weight,500)]",
  "udc:data-[state=on]:shadow-[var(--udc-segmented-on-shadow,0_1px_3px_0_#0000001a,0_1px_2px_-1px_#0000001a)]",
  "udc:disabled:pointer-events-none udc:disabled:opacity-45",
  "udc:[&_svg]:size-3.5",
].join(" ");

/**
 * A single-choice segmented control (pages | infinite, table | cards, en | sr). Hooks:
 * `data-part="segmented"` on the group, `data-part="segmented-item"` with Radix's
 * `data-state="on" | "off"` on each option; tokens `--udc-segmented-*` (tokens.css).
 */
export function Segmented<V extends string>({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  className,
  "data-testid": testId,
}: {
  value: V;
  onChange: (v: V) => void;
  options: readonly SegmentedOption<V>[];
  "aria-label": string;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as V)}
      aria-label={ariaLabel}
      data-testid={testId}
      data-part="segmented"
      className={cn(SEGMENTED_ROOT, className)}
    >
      {options.map((o) => {
        const item = (
          <ToggleGroup.Item
            key={o.value}
            value={o.value}
            data-testid={o.testId}
            disabled={o.disabled}
            data-part="segmented-item"
            className={SEGMENTED_ITEM}
          >
            {o.label}
          </ToggleGroup.Item>
        );
        // A disabled button gets no pointer events: the tooltip hangs on a wrapper.
        return o.tooltip ? (
          <Tip key={o.value} label={o.tooltip}>
            <span className="udc:inline-flex">{item}</span>
          </Tip>
        ) : (
          item
        );
      })}
    </ToggleGroup.Root>
  );
}
