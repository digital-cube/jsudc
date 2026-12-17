import { type ComponentProps, type CSSProperties, forwardRef } from "react";
import { cn } from "../../lib/utils.js";

/** `"loading"` below `max`, `"complete"` at it, `"indeterminate"` without a value. */
export type ProgressState = "indeterminate" | "loading" | "complete";

export interface ProgressProps extends Omit<ComponentProps<"div">, "children"> {
  /**
   * How far it is, from 0 to `max` (clamped). `null`, missing or not a number: indeterminate,
   * a stripe running along the track and no `aria-valuenow`.
   */
  value?: number | null;
  /** The value that fills the bar; default 100. A value that is not a positive number is 100. */
  max?: number;
}

/**
 * A thin progress bar: `role="progressbar"` with `aria-valuenow` / `-valuemin` / `-valuemax`
 * (left out while indeterminate). Name it with `aria-label` or `aria-labelledby`. It fills
 * from the inline start, so from the right in a right-to-left document; the indeterminate
 * stripe stands still under `prefers-reduced-motion`. Tokens: `--udc-progress-height`,
 * `-track`, `-fill`, `-radius`.
 */
export const Progress = forwardRef<HTMLDivElement, ProgressProps>(function Progress(
  { value, max: maxProp, className, style, ...props },
  ref,
) {
  const max =
    typeof maxProp === "number" && Number.isFinite(maxProp) && maxProp > 0 ? maxProp : 100;
  const known = typeof value === "number" && Number.isFinite(value);
  const now = known ? Math.min(Math.max(value, 0), max) : null;
  const state: ProgressState = now == null ? "indeterminate" : now >= max ? "complete" : "loading";
  return (
    <div
      ref={ref}
      role="progressbar"
      aria-valuemin={now == null ? undefined : 0}
      aria-valuemax={now == null ? undefined : max}
      aria-valuenow={now ?? undefined}
      data-part="progress"
      data-state={state}
      data-value={now ?? undefined}
      data-max={max}
      className={cn("udc-progress", className)}
      style={
        now == null
          ? style
          : ({ "--udc-progress-value": `${(now / max) * 100}%`, ...style } as CSSProperties)
      }
      {...props}
    >
      <div data-part="progress-fill" className="udc-progress-fill" />
    </div>
  );
});
