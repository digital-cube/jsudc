// M13: the kit's Stepper — an ordered list of steps, done / current / upcoming from `current`,
// `aria-current="step"`, an error mark, and done steps as buttons when `onStepSelect` is given.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Stepper, type StepperStep } from "../src/components/ui/stepper";

const STEPS: StepperStep[] = [
  { id: "file", label: "Choose the file" },
  { id: "columns", label: "Match the columns", description: "Excel → parts" },
  { id: "check", label: "Check the rows" },
  { id: "import", label: "Import" },
];

const items = () => screen.getAllByRole("listitem");
type Four = [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
const four = () => items() as Four;
const states = () => items().map((li) => li.getAttribute("data-state"));
const marker = (li: HTMLElement) => li.querySelector('[data-part="stepper-marker"]') as HTMLElement;

const THREE = STEPS.slice(0, 3);

/** A host holding `current`, with its own Next button, that goes back through `onStepSelect`. */
function Host() {
  const [at, setAt] = useState("file");
  const next = () => setAt(THREE[THREE.findIndex((s) => s.id === at) + 1]?.id ?? at);
  return (
    <>
      <Stepper steps={THREE} current={at} aria-label="Import" onStepSelect={setAt} />
      <button type="button" onClick={next}>
        Next
      </button>
    </>
  );
}

describe("Stepper", () => {
  it("is an ordered list named by aria-label, horizontal by default", () => {
    render(<Stepper steps={STEPS} current="columns" aria-label="Import of parts" />);
    const list = screen.getByRole("list", { name: "Import of parts" });
    expect(list.tagName).toBe("OL");
    expect(list).toHaveAttribute("data-part", "stepper");
    expect(list).toHaveAttribute("data-orientation", "horizontal");
    expect(items()).toHaveLength(4);
  });

  it("before current is done, current is current, the rest upcoming", () => {
    render(<Stepper steps={STEPS} current="check" aria-label="Import" />);
    expect(states()).toEqual(["done", "done", "current", "upcoming"]);
    const [a, b, c, d] = four();
    expect(c).toHaveAttribute("aria-current", "step");
    for (const li of [a, b, d]) expect(li).not.toHaveAttribute("aria-current");
    expect(items().map((li) => li.getAttribute("data-step"))).toEqual([
      "file",
      "columns",
      "check",
      "import",
    ]);
  });

  it("a done step shows a check instead of its number; the others their number", () => {
    render(<Stepper steps={STEPS} current="check" aria-label="Import" />);
    const [a, b, c, d] = four();
    for (const li of [a, b]) {
      expect(marker(li).querySelector("svg")).not.toBeNull();
      expect(marker(li)).toHaveTextContent("");
    }
    expect(marker(c)).toHaveTextContent("3");
    expect(marker(d)).toHaveTextContent("4");
    for (const li of items()) expect(marker(li)).toHaveAttribute("aria-hidden", "true");
  });

  it("a done step is read as completed, the current one not", () => {
    render(<Stepper steps={STEPS} current="columns" aria-label="Import" doneLabel="gotovo" />);
    const [a, b] = four();
    expect(a).toHaveTextContent("Choose the file (gotovo)");
    expect(b).toHaveAttribute("data-state", "current");
    expect(b).not.toHaveTextContent("gotovo");
    expect(screen.getByRole("list")).toHaveAccessibleName("Import");
  });

  it("parts: marker, label, description, connector between steps (none after the last)", () => {
    render(<Stepper steps={STEPS} current="file" aria-label="Import" />);
    const [a, b, , d] = four();
    expect(b.querySelector('[data-part="stepper-label"]')).toHaveTextContent("Match the columns");
    expect(b.querySelector('[data-part="stepper-description"]')).toHaveTextContent("Excel → parts");
    expect(a.querySelector('[data-part="stepper-description"]')).toBeNull();
    expect(a.querySelector('[data-part="stepper-connector"]')).not.toBeNull();
    expect(d.querySelector('[data-part="stepper-connector"]')).toBeNull();
  });

  it("state: error overrides the mark (a cross) and is read, its place kept in data-state", () => {
    const steps = STEPS.map((s) => (s.id === "columns" ? { ...s, state: "error" as const } : s));
    render(<Stepper steps={steps} current="check" aria-label="Import" />);
    const b = four()[1];
    expect(b).toHaveAttribute("data-state", "done");
    expect(b).toHaveAttribute("data-error", "");
    expect(marker(b).querySelector("svg")).not.toBeNull();
    expect(b).toHaveTextContent("Match the columns (error)");
    expect(four()[0]).not.toHaveAttribute("data-error");
  });

  it("an unknown current: every step upcoming, none current", () => {
    render(<Stepper steps={STEPS} current="nope" aria-label="Import" />);
    expect(states()).toEqual(["upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(screen.queryByRole("listitem", { current: "step" })).toBeNull();
  });

  it("without onStepSelect no step is a button", () => {
    render(<Stepper steps={STEPS} current="import" aria-label="Import" />);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("with onStepSelect only done steps that are not disabled are buttons", () => {
    const steps = STEPS.map((s) => (s.id === "columns" ? { ...s, disabled: true } : s));
    render(<Stepper steps={steps} current="check" aria-label="Import" onStepSelect={() => {}} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName("Choose the file (completed)");
    expect(within(four()[0]).getByRole("button")).toBe(buttons[0]);
    expect(four()[1]).toHaveAttribute("data-disabled", "");
  });

  it("keyboard: Tab reaches the done steps only, Enter and Space go back", async () => {
    const user = userEvent.setup();
    const onStepSelect = vi.fn();
    render(
      <>
        <button type="button">before</button>
        <Stepper steps={STEPS} current="check" aria-label="Import" onStepSelect={onStepSelect} />
        <button type="button">after</button>
      </>,
    );
    screen.getByRole("button", { name: "before" }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: /Choose the file/ })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onStepSelect).toHaveBeenLastCalledWith("file");
    await user.tab();
    expect(screen.getByRole("button", { name: /Match the columns/ })).toHaveFocus();
    await user.keyboard(" ");
    expect(onStepSelect).toHaveBeenLastCalledWith("columns");
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
    expect(onStepSelect).toHaveBeenCalledTimes(2);
  });

  it("controlled by the host: moving through three steps and back by a click", async () => {
    const user = userEvent.setup();
    render(<Host />);
    expect(states()).toEqual(["current", "upcoming", "upcoming"]);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(states()).toEqual(["done", "current", "upcoming"]);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(states()).toEqual(["done", "done", "current"]);
    await user.click(screen.getByRole("button", { name: /Choose the file/ }));
    expect(states()).toEqual(["current", "upcoming", "upcoming"]);
  });

  it("vertical orientation, className and other props through, the ref on the list", () => {
    const ref = createRef<HTMLOListElement>();
    render(
      <Stepper
        ref={ref}
        steps={STEPS}
        current="file"
        orientation="vertical"
        aria-labelledby="t"
        className="mine"
        data-testid="st"
      />,
    );
    const list = screen.getByTestId("st");
    expect(ref.current).toBe(list);
    expect(list).toHaveAttribute("data-orientation", "vertical");
    expect(list).toHaveAttribute("aria-labelledby", "t");
    expect(list).toHaveClass("udc-stepper", "mine");
  });

  describe("a step's content (P16)", () => {
    const WITH_CONTENT: StepperStep[] = [
      { id: "file", label: "Choose the file" },
      {
        id: "columns",
        label: "Match the columns",
        description: "Excel → parts",
        content: (
          <>
            <p>Pick a column for every field.</p>
            <button type="button">Auto-match</button>
          </>
        ),
      },
      { id: "check", label: "Check the rows", content: <p>412 rows</p> },
    ];
    const contentOf = (li: HTMLElement) =>
      li.querySelector('[data-part="stepper-content"]') as HTMLElement | null;

    it("vertical: drawn in the step's <li>, after the trigger, not inside it", () => {
      render(
        <Stepper steps={WITH_CONTENT} current="columns" orientation="vertical" aria-label="I" />,
      );
      const [, b, c] = items() as [HTMLElement, HTMLElement, HTMLElement];
      const content = contentOf(b);
      expect(content).not.toBeNull();
      expect(content?.parentElement).toBe(b);
      expect(content).toHaveClass("udc-stepper-content");
      expect(content).toHaveTextContent("Pick a column for every field.");
      const trigger = b.querySelector('[data-part="stepper-trigger"]') as HTMLElement;
      expect(trigger.contains(content)).toBe(false);
      // after the label and the description, before the connector
      expect(trigger.nextElementSibling).toBe(content);
      expect(content?.nextElementSibling).toHaveAttribute("data-part", "stepper-connector");
      // an upcoming step's content is drawn too; the last one has no connector after it
      expect(contentOf(c)).toHaveTextContent("412 rows");
      expect(contentOf(c)?.nextElementSibling).toBeNull();
      // accessibility unchanged
      expect(b).toHaveAttribute("aria-current", "step");
      expect(screen.getByRole("button", { name: "Auto-match" })).toBeInTheDocument();
    });

    it("a done step that is a button: its content's own button stands outside the trigger", async () => {
      const user = userEvent.setup();
      const onStepSelect = vi.fn();
      const onAuto = vi.fn();
      const steps = WITH_CONTENT.map((s) =>
        s.id === "columns"
          ? {
              ...s,
              content: (
                <button type="button" onClick={onAuto}>
                  Auto-match
                </button>
              ),
            }
          : s,
      );
      render(
        <Stepper
          steps={steps}
          current="check"
          orientation="vertical"
          aria-label="I"
          onStepSelect={onStepSelect}
        />,
      );
      const trigger = screen.getByRole("button", { name: /Match the columns/ });
      expect(trigger).not.toHaveTextContent("Auto-match");
      const auto = screen.getByRole("button", { name: "Auto-match" });
      expect(trigger.contains(auto)).toBe(false);
      await user.click(auto);
      expect(onAuto).toHaveBeenCalledTimes(1);
      expect(onStepSelect).not.toHaveBeenCalled();
      await user.click(trigger);
      expect(onStepSelect).toHaveBeenCalledWith("columns");
    });

    it("horizontal: the content is not drawn (the host holds it)", () => {
      render(<Stepper steps={WITH_CONTENT} current="columns" aria-label="I" />);
      expect(document.querySelector('[data-part="stepper-content"]')).toBeNull();
      expect(screen.queryByText("Pick a column for every field.")).toBeNull();
    });

    it("without content nothing new in the DOM", () => {
      const plain = WITH_CONTENT.map(({ content: _, ...s }) => s);
      const a = render(
        <Stepper steps={plain} current="columns" orientation="vertical" aria-label="I" />,
      ).container.innerHTML;
      expect(a).not.toContain("stepper-content");
      // each <li>: the trigger and the connector, as 0.23.0 drew it
      for (const li of items()) {
        expect([...li.children].map((el) => el.getAttribute("data-part"))).toEqual(
          li === items().at(-1) ? ["stepper-trigger"] : ["stepper-trigger", "stepper-connector"],
        );
      }
      const nulls = WITH_CONTENT.map((s) => ({ ...s, content: null }));
      const b = render(
        <Stepper steps={nulls} current="columns" orientation="vertical" aria-label="I" />,
      ).container.innerHTML;
      expect(b).toBe(a);
    });
  });
});
