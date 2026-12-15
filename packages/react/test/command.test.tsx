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
