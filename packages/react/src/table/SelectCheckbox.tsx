import { type KeyboardEvent, type MouseEvent, useEffect, useRef } from "react";
import { cn } from "../lib/utils.js";
import type { RowSelectControl } from "../rows/useRowSelection.js";
import { useUiKit } from "../ui-kit/context.js";

/**
 * The selection checkbox of a row, a card or the page: a native checkbox (it
 * has the indeterminate state and reports a shift-click), labelled for screen
 * readers. `onToggle(range)`: `range` is true for a shift-click. The label
 * around it widens the hit area to the whole cell. `reveal` (M9): the table's checkbox, which
 * a table with `data-select-visibility="hover"` hides at rest (`udc-select-reveal`); it then
 * carries `data-checked` while checked, which keeps it shown.
 *
 * `control="kit"` (P5): the UI kit's `Checkbox` instead (the host's own when it set a kit), with
 * the same name, test id, `disabled` and mixed state (`indeterminate`). The kit's box reports
 * no modifier keys, so the shift of the press that toggles it is read here, on the label, from
 * the mouse button going down or the key (Space) that toggles it.
 */
export function SelectCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  label,
  onToggle,
  className,
  reveal = false,
  control = "native",
  "data-testid": testId,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  label: string;
  onToggle: (range: boolean) => void;
  className?: string;
  reveal?: boolean;
  control?: RowSelectControl | undefined;
  "data-testid"?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const shift = useRef(false);
  const kit = control === "kit";
  const KitCheckbox = useUiKit().Checkbox;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the kit's Checkbox (a button) or the input below.
    <label
      data-checked={reveal && (checked || indeterminate) ? true : undefined}
      data-select-control={kit ? "kit" : undefined}
      className={cn(
        reveal && "udc-select-reveal",
        "udc-select udc:flex udc:h-full udc:w-full udc:cursor-pointer udc:items-center udc:justify-center",
        className,
      )}
      // A shift-click selects a range: keep the browser from selecting text on the way.
      onMouseDown={(e: MouseEvent) => {
        shift.current = e.shiftKey;
        if (e.shiftKey) e.preventDefault();
      }}
      {...(kit
        ? {
            onKeyDown: (e: KeyboardEvent) => {
              shift.current = e.shiftKey;
            },
            // A click with no press before it (a synthetic one) still carries its modifiers.
            onClickCapture: (e: MouseEvent) => {
              if (e.shiftKey) shift.current = true;
            },
          }
        : {})}
    >
      {kit ? (
        <KitCheckbox
          data-testid={testId}
          aria-label={label}
          checked={checked}
          // Only when mixed: a host's kit that spreads its props on an <input> hears nothing new.
          {...(indeterminate ? { indeterminate: true } : {})}
          disabled={disabled}
          className="udc:cursor-pointer udc:disabled:cursor-default"
          onCheckedChange={() => {
            const range = shift.current;
            shift.current = false;
            onToggle(range);
          }}
        />
      ) : (
        <input
          ref={ref}
          type="checkbox"
          data-testid={testId}
          aria-label={label}
          aria-checked={indeterminate ? "mixed" : checked}
          checked={checked}
          disabled={disabled}
          onChange={() => {}}
          onClick={(e) => onToggle(e.shiftKey)}
          className="udc:size-4 udc:cursor-pointer udc:accent-primary udc:disabled:cursor-default"
        />
      )}
    </label>
  );
}
