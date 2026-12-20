import { Check, X } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode } from "react";
import { cn } from "../../lib/utils.js";

/** Where a step stands against `current`: before it, it, or after it. */
export type StepperStepState = "done" | "current" | "upcoming";

/** One step of a `Stepper`. */
export interface StepperStep {
  /** Its key, and what `current` and `onStepSelect` speak of. */
  id: string;
  label: ReactNode;
  /** A smaller line under the label. */
  description?: ReactNode;
  /** A done step one cannot go back to: not a button even with `onStepSelect`. */
  disabled?: boolean;
  /** `"error"`: a cross in its marker and the label in the danger colour, whatever its place. */
  state?: "error";
  /**
   * What the step holds — text, buttons, a drop zone, a table — drawn in its `<li>` under the
   * label and the description, in the column beside the marker, the rail running past it to the
   * next marker (`data-part="stepper-content"`). Outside the trigger: a done step that is a
   * button (`onStepSelect`) does not wrap it. Vertical only: a horizontal stepper does not draw
   * it (its host holds the step's content under the row, as before).
   */
  content?: ReactNode;
}

export type StepperOrientation = "horizontal" | "vertical";

export interface StepperProps extends Omit<ComponentProps<"ol">, "children"> {
  steps: readonly StepperStep[];
  /** The `id` of the step the person is on; the steps before it are done. */
  current: string;
  /** `"horizontal"` (default): a row; `"vertical"`: a column. */
  orientation?: StepperOrientation;
  /**
   * Given, a done step is a button that calls it with the step's `id` (going back); the current
   * and the upcoming steps never are. Not given, every step is a plain item.
   */
  onStepSelect?: (id: string) => void;
  /** Read after a done step's label; default "completed". */
  doneLabel?: string;
  /** Read after the label of a step with `state: "error"`; default "error". */
  errorLabel?: string;
}

/**
 * A numbered row of steps, presentational: the host holds `current` and the steps' content
 * (a vertical stepper draws a step's `content` beside its marker, under its label).
 * An ordered list; each item is `done` (a check), `current` (`aria-current="step"`) or
 * `upcoming` (its number), in `data-state`. With `onStepSelect` a done step is a button.
 * Horizontal, it is a size container: under 32rem only the current step's label stays on the
 * screen (the others are visually hidden, still read), the numbers stay.
 */
export const Stepper = forwardRef<HTMLOListElement, StepperProps>(function Stepper(
  {
    steps,
    current,
    orientation = "horizontal",
    onStepSelect,
    doneLabel = "completed",
    errorLabel = "error",
    className,
    ...props
  },
  ref,
) {
  const at = steps.findIndex((s) => s.id === current);
  return (
    <ol
      ref={ref}
      data-part="stepper"
      data-orientation={orientation}
      className={cn("udc-stepper", className)}
      {...props}
    >
      {steps.map((step, i) => {
        const state: StepperStepState =
          at < 0 || i > at ? "upcoming" : i === at ? "current" : "done";
        const error = step.state === "error";
        const button = state === "done" && !step.disabled && onStepSelect != null;
        const note = error ? errorLabel : state === "done" ? doneLabel : null;
        const inner = (
          <>
            <span data-part="stepper-marker" className="udc-stepper-marker" aria-hidden>
              {error ? <X strokeWidth={3} /> : state === "done" ? <Check strokeWidth={3} /> : i + 1}
            </span>
            <span data-part="stepper-text" className="udc-stepper-text">
              <span data-part="stepper-label" className="udc-stepper-label">
                {step.label}
                {note ? (
                  <>
                    {" "}
                    <span className="udc:sr-only">({note})</span>
                  </>
                ) : null}
              </span>
              {step.description != null ? (
                <span data-part="stepper-description" className="udc-stepper-description">
                  {step.description}
                </span>
              ) : null}
            </span>
          </>
        );
        return (
          <li
            key={step.id}
            data-part="stepper-item"
            data-state={state}
            data-step={step.id}
            data-error={error ? "" : undefined}
            data-disabled={step.disabled ? "" : undefined}
            aria-current={state === "current" ? "step" : undefined}
            className="udc-stepper-item"
          >
            {button ? (
              <button
                type="button"
                data-part="stepper-trigger"
                className="udc-stepper-trigger"
                onClick={() => onStepSelect(step.id)}
              >
                {inner}
              </button>
            ) : (
              <div data-part="stepper-trigger" className="udc-stepper-trigger">
                {inner}
              </div>
            )}
            {orientation === "vertical" && step.content != null ? (
              <div data-part="stepper-content" className="udc-stepper-content">
                {step.content}
              </div>
            ) : null}
            {i < steps.length - 1 ? (
              <span data-part="stepper-connector" className="udc-stepper-connector" aria-hidden />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
});
