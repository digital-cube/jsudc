// J14: the kit's Command — a search row over a filtered list, arrow keys / Home / End / Enter with
// aria-activedescendant, single and multiple choice with a check mark, keepOpen inside the kit's
// Popover (a combobox), groups and the empty state.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  type CommandProps,
  CommandSeparator,
  CommandStatus,
  commandFilter,
} from "../src/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../src/components/ui/popover";
import { UdcI18nProvider } from "../src/i18n/i18n";

function Fruits(props: Partial<CommandProps>) {
  return (
    <Command label="Fruit" {...(props as CommandProps)}>
      <CommandInput />
      <CommandList>
        <CommandEmpty />
        <CommandGroup heading="Sweet">
          <CommandItem value="apple">Apple</CommandItem>
          <CommandItem value="banana" keywords={["yellow"]}>
            Banana
          </CommandItem>
          <CommandItem value="cherry" disabled>
            Cherry
          </CommandItem>
        </CommandGroup>
        <CommandSeparator data-testid="sep" />
        <CommandGroup heading="Sour">
          <CommandItem value="lemon">Lemon</CommandItem>
          <CommandItem value="lime">Lime</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

const input = () => screen.getByRole("combobox");
const names = () => screen.queryAllByRole("option").map((o) => o.textContent);
const active = () => {
  const id = input().getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : null;
};

describe("Command", () => {
  it("wires the roles: a combobox over a labelled listbox of options in groups", () => {
    render(<Fruits />);
    const box = screen.getByRole("listbox", { name: "Fruit" });
    expect(input()).toHaveAttribute("aria-controls", box.id);
    expect(input()).toHaveAttribute("aria-expanded", "true");
    expect(input()).toHaveAccessibleName("Fruit");
    expect(screen.getByRole("group", { name: "Sweet" })).toBeInTheDocument();
    expect(names()).toEqual(["Apple", "Banana", "Cherry", "Lemon", "Lime"]);
    expect(screen.getByRole("option", { name: "Cherry" })).toHaveAttribute("aria-disabled", "true");
    expect(active()).toBe("Apple");
  });

  it("filters as one types: text and keywords, any case; groups and separators follow", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.type(input(), "LI");
    expect(names()).toEqual(["Lime"]);
    const [sweet, sour] = document.querySelectorAll('[role="group"]');
    expect(sweet).toHaveAttribute("hidden");
    expect(sour).not.toHaveAttribute("hidden");
    expect(screen.queryByTestId("sep")).toBeNull();
    expect(active()).toBe("Lime");
    await user.clear(input());
    await user.type(input(), "yellow");
    expect(names()).toEqual(["Banana"]);
    await user.type(input(), "zz");
    expect(names()).toEqual([]);
    expect(screen.getByText("No match")).toBeInTheDocument();
    await user.clear(input());
    expect(screen.queryByText("No match")).toBeNull();
    expect(names()).toHaveLength(5);
  });

  it("moves with ArrowDown / ArrowUp / Home / End, skipping disabled items", async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe("Banana");
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe("Lemon");
    await user.keyboard("{End}");
    expect(active()).toBe("Lime");
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe("Lime");
    await user.keyboard("{Home}");
    expect(active()).toBe("Apple");
    await user.keyboard("{ArrowUp}");
    expect(active()).toBe("Apple");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("data-active", "true");
  });

  it("loop wraps the ends", async () => {
    const user = userEvent.setup();
    render(<Fruits loop />);
    await user.click(input());
    await user.keyboard("{ArrowUp}");
    expect(active()).toBe("Lime");
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe("Apple");
  });

  it("single: Enter chooses the active item and ticks it alone", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(input());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith("banana");
    expect(screen.getByRole("option", { name: "Banana" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("option", { name: "Lime" }));
    expect(onValueChange).toHaveBeenLastCalledWith("lime");
    expect(
      screen.getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true"),
    ).toHaveLength(1);
    expect(screen.getByRole("listbox")).not.toHaveAttribute("aria-multiselectable");
  });

  it("a disabled item is not chosen by a click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits onValueChange={onValueChange} />);
    await user.click(screen.getByRole("option", { name: "Cherry" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("multiple: each choice toggles one item, the check marks follow", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Fruits multiple defaultValue={["lime"]} onValueChange={onValueChange} />);
    expect(screen.getByRole("listbox")).toHaveAttribute("aria-multiselectable", "true");
    // The first chosen item is the active one on open.
    expect(active()).toBe("Lime");
    await user.click(input());
    await user.keyboard("{Home}{Enter}{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(["lime", "apple", "banana"]);
    await user.keyboard("{End}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith(["apple", "banana"]);
    const ticked = screen
      .getAllByRole("option")
      .filter((o) => o.getAttribute("aria-selected") === "true")
      .map((o) => o.textContent);
    expect(ticked).toEqual(["Apple", "Banana"]);
    expect(
      screen.getByRole("option", { name: "Apple" }).querySelector('[data-slot="command-check"]'),
    ).not.toHaveClass("udc:invisible");
    expect(
      screen.getByRole("option", { name: "Lime" }).querySelector('[data-slot="command-check"]'),
    ).toHaveClass("udc:invisible");
  });

  it("a controlled value is what is ticked", () => {
    const { rerender } = render(<Fruits value="apple" />);
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "true");
    rerender(<Fruits value={null} />);
    expect(screen.getByRole("option", { name: "Apple" })).toHaveAttribute("aria-selected", "false");
  });

  it("checkmarks={false} draws no check column", () => {
    render(<Fruits checkmarks={false} />);
    expect(document.querySelector('[data-slot="command-check"]')).toBeNull();
  });

  it("shouldFilter={false} leaves the list to the host; a custom filter replaces the default", async () => {
    const user = userEvent.setup();
    const onSearchChange = vi.fn();
    const { unmount } = render(<Fruits shouldFilter={false} onSearchChange={onSearchChange} />);
    await user.type(input(), "zz");
    expect(names()).toHaveLength(5);
    expect(onSearchChange).toHaveBeenLastCalledWith("zz");
    unmount();
    render(<Fruits filter={(item, s) => item.value.startsWith(s)} />);
    await user.type(input(), "l");
    expect(names()).toEqual(["Lemon", "Lime"]);
  });

  it("commandFilter: every word, in the text or the keywords", () => {
    const item = { value: "fr", text: "France", keywords: ["Paris"] };
    expect(commandFilter(item, "fra par")).toBe(true);
    expect(commandFilter(item, "fra lyon")).toBe(false);
  });

  it("onSelect on an item runs with its value", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Command>
        <CommandInput aria-label="Run" />
        <CommandList>
          <CommandItem value="open" onSelect={onSelect}>
            Open
          </CommandItem>
        </CommandList>
      </Command>,
    );
    await user.click(input());
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("open");
  });

  it("without a search row the list takes the focus and points at the active item", async () => {
    const user = userEvent.setup();
    render(
      <Command label="Size">
        <CommandList>
          <CommandItem value="s">Small</CommandItem>
          <CommandItem value="m">Medium</CommandItem>
        </CommandList>
      </Command>,
    );
    const box = screen.getByRole("listbox", { name: "Size" });
    expect(box).toHaveAttribute("tabindex", "0");
    await user.tab();
    expect(box).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(
      document.getElementById(box.getAttribute("aria-activedescendant") ?? ""),
    ).toHaveTextContent("Medium");
  });

  it("translates the placeholder and the empty text", async () => {
    const user = userEvent.setup();
    render(
      <UdcI18nProvider locale="sr" htmlLang={false}>
        <Fruits />
      </UdcI18nProvider>,
    );
    expect(input()).toHaveAttribute("placeholder", "Pretraga…");
    await user.type(input(), "zz");
    expect(screen.getByText("Nema rezultata")).toBeInTheDocument();
  });
});

function Combo({ multiple, keepOpen }: { multiple?: boolean; keepOpen?: boolean }) {
  const [value, setValue] = useState<string[]>([]);
  const [one, setOne] = useState<string | null>(null);
  const items = (
    <CommandList>
      <CommandItem value="ada">Ada</CommandItem>
      <CommandItem value="grace">Grace</CommandItem>
    </CommandList>
  );
  return (
    <Popover>
      <PopoverTrigger>{multiple ? value.join(",") || "Pick" : (one ?? "Pick")}</PopoverTrigger>
      <PopoverContent data-testid="panel" className="udc:p-0">
        {multiple ? (
          <Command
            label="People"
            multiple
            value={value}
            onValueChange={setValue}
            keepOpen={keepOpen}
          >
            <CommandInput />
            {items}
          </Command>
        ) : (
          <Command label="People" value={one} onValueChange={setOne} keepOpen={keepOpen}>
            <CommandInput />
            {items}
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}

describe("Command in the kit's Popover (a combobox)", () => {
  it("single: a choice closes the popover", async () => {
    const user = userEvent.setup();
    render(<Combo />);
    await user.click(screen.getByRole("button", { name: "Pick" }));
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.queryByTestId("panel")).toBeNull();
    expect(screen.getByRole("button", { name: "grace" })).toBeInTheDocument();
  });

  it("single with keepOpen: the popover stays", async () => {
    const user = userEvent.setup();
    render(<Combo keepOpen />);
    await user.click(screen.getByRole("button", { name: "Pick" }));
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("panel")).toBeInTheDocument();
  });

  it("multiple: stays open by default and ticks several", async () => {
    const user = userEvent.setup();
    render(<Combo multiple />);
    await user.click(screen.getByRole("button", { name: "Pick" }));
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(screen.getByTestId("panel")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ada,grace" })).toBeInTheDocument();
  });

  it("multiple with keepOpen={false}: a choice closes it", async () => {
    const user = userEvent.setup();
    render(<Combo multiple keepOpen={false} />);
    await user.click(screen.getByRole("button", { name: "Pick" }));
    await user.keyboard("{Enter}");
    expect(screen.queryByTestId("panel")).toBeNull();
  });

  it("onClose is called after a choice outside a popover", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Fruits onClose={onClose} />);
    await user.click(screen.getByRole("option", { name: "Apple" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("the search row has the focus when the popover opens", async () => {
    const user = userEvent.setup();
    render(<Combo />);
    await user.click(screen.getByRole("button", { name: "Pick" }));
    await act(async () => {});
    expect(input()).toHaveFocus();
  });
});

// M11 (TCKD5T5WNY): the check mark's side, Home / End left to the text, a status line under the
// items, and the measures as tokens. jsdom computes no Tailwind: the computed measures are the
// Cypress spec's (command-tokens.cy.ts); here the hooks, the order and the classes.
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);
const kids = (o: HTMLElement) =>
  Array.from(o.childNodes).map((n) =>
    n.nodeType === Node.TEXT_NODE ? "text" : (n as Element).getAttribute("data-part"),
  );

describe("Command M11: the check mark's side", () => {
  it("default start: the mark before the label, on the root data-check-position=start", () => {
    render(<Fruits defaultValue="apple" />);
    const root = document.querySelector('[data-slot="command"]');
    expect(root).toHaveAttribute("data-check-position", "start");
    const apple = screen.getByRole("option", { name: "Apple" });
    expect(kids(apple)).toEqual(["command-check", "text"]);
    expect(apple.querySelector('[data-part="command-check"]')).not.toHaveClass("udc:ml-auto");
  });

  it("end: the mark after the label at the row's end; an unchosen item keeps its box", () => {
    render(<Fruits checkPosition="end" defaultValue="apple" />);
    expect(document.querySelector('[data-slot="command"]')).toHaveAttribute(
      "data-check-position",
      "end",
    );
    const apple = screen.getByRole("option", { name: "Apple" });
    const lime = screen.getByRole("option", { name: "Lime" });
    expect(kids(apple)).toEqual(["text", "command-check"]);
    expect(kids(lime)).toEqual(["text", "command-check"]);
    const on = apple.querySelector('[data-part="command-check"]');
    const off = lime.querySelector('[data-part="command-check"]');
    expect(on).toHaveClass("udc:ml-auto");
    expect(on).not.toHaveClass("udc:invisible");
    // invisible, not removed: the box stays and the labels line up.
    expect(off).toHaveClass("udc:ml-auto", "udc:invisible");
    expect(off).toHaveAttribute("aria-hidden", "true");
  });

  it("checkmarks={false} draws no mark in either position", () => {
    render(<Fruits checkmarks={false} checkPosition="end" />);
    expect(document.querySelector('[data-part="command-check"]')).toBeNull();
  });
});

describe("Command M11: Home / End", () => {
  it('default "list": Ctrl+Home / Ctrl+End and Meta+Home / Meta+End move the active item too', async () => {
    const user = userEvent.setup();
    render(<Fruits />);
    await user.click(input());
    await user.keyboard("{Control>}{End}{/Control}");
    expect(active()).toBe("Lime");
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(active()).toBe("Apple");
    await user.keyboard("{Meta>}{End}{/Meta}");
    expect(active()).toBe("Lime");
  });

  it('"input": Home / End move the caret and not the active item', async () => {
    const user = userEvent.setup();
    render(<Fruits homeEnd="input" shouldFilter={false} />);
    const field = input() as HTMLInputElement;
    await user.type(field, "abc");
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe("Banana");
    await user.keyboard("{Home}");
    expect(field.selectionStart).toBe(0);
    expect(active()).toBe("Banana");
    await user.keyboard("{End}");
    expect(field.selectionStart).toBe(3);
    expect(active()).toBe("Banana");
  });

  it('"input": the keys are not prevented, so the browser moves the caret', () => {
    render(<Fruits homeEnd="input" />);
    for (const key of ["Home", "End"]) {
      const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      input().dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    const ctrl = new KeyboardEvent("keydown", {
      key: "End",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    input().dispatchEvent(ctrl);
    expect(ctrl.defaultPrevented).toBe(true);
  });

  it('"input": Ctrl+Home / Ctrl+End (Meta on a Mac) go to the first / last item', async () => {
    const user = userEvent.setup();
    render(<Fruits homeEnd="input" />);
    await user.click(input());
    await user.keyboard("{Control>}{End}{/Control}");
    expect(active()).toBe("Lime");
    expect(input()).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Lime" }).id,
    );
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(active()).toBe("Apple");
    await user.keyboard("{Meta>}{End}{/Meta}");
    expect(active()).toBe("Lime");
  });

  it('"input" without a search row: Home / End still move the list (there is no caret)', async () => {
    const user = userEvent.setup();
    render(
      <Command label="Size" homeEnd="input">
        <CommandList>
          <CommandItem value="s">Small</CommandItem>
          <CommandItem value="m">Medium</CommandItem>
          <CommandItem value="l">Large</CommandItem>
        </CommandList>
      </Command>,
    );
    const box = screen.getByRole("listbox", { name: "Size" });
    await user.tab();
    await user.keyboard("{End}");
    expect(
      document.getElementById(box.getAttribute("aria-activedescendant") ?? ""),
    ).toHaveTextContent("Large");
  });
});

function Searching({ status }: { status: string }) {
  return (
    <Command label="Fruit">
      <CommandInput />
      <CommandList>
        <CommandItem value="apple">Apple</CommandItem>
        <CommandItem value="lime">Lime</CommandItem>
      </CommandList>
      <CommandStatus data-testid="status">{status}</CommandStatus>
    </Command>
  );
}

describe("Command M11: CommandStatus", () => {
  it("a polite status line under the list, not an option, never focusable", () => {
    const { rerender } = render(<Searching status="Searching…" />);
    const line = screen.getByRole("status");
    expect(line).toBe(screen.getByTestId("status"));
    expect(line).toHaveAttribute("aria-live", "polite");
    expect(line).toHaveAttribute("data-part", "command-status");
    expect(line).toHaveTextContent("Searching…");
    expect(line).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("listbox").contains(line)).toBe(false);
    // Under the list: it follows the listbox in the document.
    expect(
      screen.getByRole("listbox").compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(names()).toEqual(["Apple", "Lime"]);
    rerender(<Searching status="The first 20 of 140" />);
    expect(screen.getByRole("status")).toHaveTextContent("The first 20 of 140");
  });

  it("is skipped by the keys and the filter, and keeps the focus in the search row", async () => {
    const user = userEvent.setup();
    render(<Searching status="The first 2 of 140" />);
    await user.click(input());
    await user.keyboard("{End}{ArrowDown}");
    expect(active()).toBe("Lime");
    await user.keyboard("{Home}{ArrowUp}");
    expect(active()).toBe("Apple");
    await user.type(input(), "status first");
    expect(names()).toEqual([]);
    expect(screen.getByRole("status")).toHaveTextContent("The first 2 of 140");
    await user.click(screen.getByRole("status"));
    expect(input()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("status")).not.toHaveFocus();
  });

  it("must be inside a Command", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<CommandStatus />)).toThrow("<CommandStatus> must be inside <Command>");
    vi.restoreAllMocks();
  });
});

describe("Command M11: measures as tokens, 0.20.0's values as fallbacks", () => {
  it("the search row, the list, a group and an item read --udc-command-*", () => {
    render(<Fruits />);
    const row = document.querySelector('[data-slot="command-input"]') as Element;
    const list = screen.getByRole("listbox");
    const group = screen.getByRole("group", { name: "Sweet" });
    const item = screen.getByRole("option", { name: "Apple" });
    // px-2.5
    expect(classes(row)).toContain("udc:px-[var(--udc-command-input-px,0.625rem)]");
    // p-1, no gutter, the thin bar (udc-scroll-thin)
    expect(list).toHaveClass(
      "udc-scroll-thin",
      "udc:max-h-72",
      "udc:p-[var(--udc-command-list-padding,0.25rem)]",
      "udc:[scrollbar-gutter:var(--udc-command-list-gutter,auto)]",
      "udc:[scrollbar-width:var(--udc-command-scrollbar-width,thin)]",
    );
    expect(classes(list)).not.toContain("udc:p-1");
    // py-1 first:pt-0
    expect(group).toHaveClass(
      "udc:p-[var(--udc-command-group-padding,0.25rem_0)]",
      "udc:first:pt-0",
    );
    // h-8
    expect(item).toHaveClass("udc:h-[var(--udc-command-item-height,2rem)]");
    expect(classes(item)).not.toContain("udc:h-8");
  });

  it("the status line pads like the search row", () => {
    render(<Searching status="" />);
    expect(screen.getByRole("status")).toHaveClass("udc:px-[var(--udc-command-input-px,0.625rem)]");
  });
});
