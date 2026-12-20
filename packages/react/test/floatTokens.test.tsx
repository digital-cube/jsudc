// N8: every floating panel of the default kit carries `udc-float` beside `udc-scope` (tokens.css
// re-points `--border` / `--hover` / `--selected` inside it to the `--udc-float-*` tokens), draws
// its edge from `--udc-float-border` and its shadow from `--udc-menu-shadow` (menus) or
// `--udc-popover-shadow` (the rest), each with 0.21.0's value as the fallback. jsdom computes no
// Tailwind: here the classes; the cascade is measured in scopedStyles.test.ts (headless Chrome)
// and in the example app (float-tokens.cy.ts).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Command, CommandInput, CommandItem, CommandList } from "../src/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/ui/dropdown-menu";
import { FLOAT_CLASS } from "../src/components/ui/float";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "../src/components/ui/hover-card";
import { Popover, PopoverContent, PopoverTrigger } from "../src/components/ui/popover";
import { Select } from "../src/components/ui/select";
import { UDC_SCOPE_CLASS } from "../src/lib/scope";

const LIGHT_5 = "0_10px_15px_-3px_oklab(0_0_0/0.05),0_4px_6px_-4px_oklab(0_0_0/0.05)";
const DARK_40 = "0_10px_15px_-3px_oklab(0_0_0/0.4),0_4px_6px_-4px_oklab(0_0_0/0.4)";

/** `udc:dark:[box-shadow:var(--udc-x,y)]` → `{ "dark box-shadow --udc-x": "y" }`, every token class. */
function tokensOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of (el.getAttribute("class") ?? "").split(/\s+/)) {
    const m =
      /^udc:((?:dark:)?)(?:\[([\w-]+):|([\w-]+)-\[(?:color:)?)var\((--udc-[\w-]+),(.*)\)\]$/.exec(
        c,
      );
    if (!m) continue;
    out[`${m[1]}${m[2] ?? m[3]} ${m[4]}`] = m[5] as string;
  }
  return out;
}

/** The look every panel shares: the scope, the float class, the edge; none of 0.21's own. */
function expectPanel(
  el: HTMLElement,
  shadow: "--udc-menu-shadow" | "--udc-popover-shadow",
  /** A panel's own tokens besides these (the menu's width and corners, P14). */
  own: Record<string, string> = {},
) {
  expect(el).toHaveClass(UDC_SCOPE_CLASS, FLOAT_CLASS, "udc:border");
  expect(tokensOf(el)).toEqual({
    "border --udc-float-border": "var(--border)",
    [`box-shadow ${shadow}`]: LIGHT_5,
    [`dark:box-shadow ${shadow}`]: DARK_40,
    ...own,
  });
  for (const gone of ["udc:border-border", "udc:shadow-lg", "udc:shadow-black/5"]) {
    expect(el).not.toHaveClass(gone);
  }
  expect(el.className).not.toMatch(/shadow-black\/40/);
}

// Radix's select scrolls its items into view and captures the pointer; jsdom has neither.
const proto = Element.prototype as unknown as Record<string, unknown>;
const stubbed: string[] = [];
beforeAll(() => {
  for (const s of ["scrollIntoView", "hasPointerCapture", "releasePointerCapture"]) {
    if (s in proto) continue;
    proto[s] = () => false;
    stubbed.push(s);
  }
});
afterAll(() => {
  for (const s of stubbed.splice(0)) delete proto[s];
});

describe("the floating panels' tokens (N8)", () => {
  it("the dropdown menu and its sub menu: the menu shadow; their items keep the page's classes", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>open</DropdownMenuTrigger>
        <DropdownMenuContent data-testid="menu">
          <DropdownMenuItem>One</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger data-testid="sub-trigger">More</DropdownMenuSubTrigger>
            <DropdownMenuSubContent data-testid="sub">
              <DropdownMenuItem>Two</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    // P14: the least width and the corners are tokens, 0.23.0's min-w-48 / -40 and rounded-lg
    // (`var(--radius)`) the fallback; an item's corners three quarters of the menu's.
    expectPanel(screen.getByTestId("menu"), "--udc-menu-shadow", {
      "min-w --udc-menu-min-width": "12rem",
      "rounded --udc-menu-radius": "var(--radius)",
    });
    expectPanel(screen.getByTestId("sub"), "--udc-menu-shadow", {
      "min-w --udc-menu-min-width": "10rem",
      "rounded --udc-menu-radius": "var(--radius)",
    });
    for (const el of [screen.getByText("One"), screen.getByTestId("sub-trigger")]) {
      expect(el).toHaveClass("udc:rounded-[calc(var(--udc-menu-radius,var(--radius))*0.75)]");
      expect(el).not.toHaveClass("udc:rounded-md");
    }
    // Inside, the page's token classes: the panel re-points the tokens they read.
    expect(screen.getByRole("separator")).toHaveClass("udc:bg-border");
    expect(screen.getByText("One")).toHaveClass("udc:data-[highlighted]:bg-hover");
    expect(screen.getByTestId("sub-trigger")).toHaveClass("udc:data-[state=open]:bg-hover");
  });

  it("the popover, and a Command inside it, inside the float class; a Command on the page is not", () => {
    render(
      <>
        <Popover open>
          <PopoverTrigger>open</PopoverTrigger>
          <PopoverContent data-testid="popover">
            <Command label="In a popover" data-testid="cmd-in">
              <CommandInput />
              <CommandList>
                <CommandItem value="a">A</CommandItem>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Command label="On the page" data-testid="cmd-page">
          <CommandInput />
          <CommandList>
            <CommandItem value="b">B</CommandItem>
          </CommandList>
        </Command>
      </>,
    );
    const popover = screen.getByTestId("popover");
    expectPanel(popover, "--udc-popover-shadow");
    // A child of the panel: tokens.css's `.udc-float > *` re-points its tokens.
    expect(screen.getByTestId("cmd-in").parentElement).toBe(popover);
    expect(screen.getByTestId("cmd-page").closest(`.${FLOAT_CLASS}`)).toBeNull();
    // The Command's own classes are the same in both places.
    const row = (id: string) =>
      screen.getByTestId(id).querySelector('[data-slot="command-input"]') as Element;
    expect(row("cmd-in").className).toBe(row("cmd-page").className);
    expect(row("cmd-in")).toHaveClass("udc:border-border");
  });

  it("the hover card", async () => {
    render(
      <HoverCard open>
        <HoverCardTrigger>Ada</HoverCardTrigger>
        <HoverCardContent data-testid="card">Analyst</HoverCardContent>
      </HoverCard>,
    );
    expectPanel(await screen.findByTestId("card"), "--udc-popover-shadow");
  });

  it("the select's list", async () => {
    render(
      <Select
        value="b"
        onValueChange={() => {}}
        options={[
          { value: "a", label: "Apple" },
          { value: "b", label: "Banana" },
        ]}
        aria-label="Fruit"
      />,
    );
    await act(async () => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: "Fruit" }), { key: "Enter" });
    });
    const list = (await screen.findByRole("listbox")).closest(`.${UDC_SCOPE_CLASS}`) as HTMLElement;
    expectPanel(list, "--udc-popover-shadow");
    expect(screen.getByRole("option", { name: "Apple" })).toHaveClass(
      "udc:data-[highlighted]:bg-hover",
    );
  });

  it("the lookup combobox's list: the float class, the edge, the popover shadow over shadow-md", () => {
    // Its list is not portalled and needs a client and lookups to render: the source is checked.
    const src = readFileSync(
      join(import.meta.dirname, "..", "src", "lookup", "LookupCombobox.tsx"),
      "utf8",
    );
    const list = /role="listbox"[\s\S]*?className=\{cn\(([\s\S]*?)\)\}/.exec(src)?.[1] ?? "";
    expect(list).toMatch(/FLOAT_CLASS,\s*FLOAT_EDGE,\s*LIST_SHADOW/);
    expect(list).not.toMatch(/border-border|shadow-md/);
    const float = readFileSync(
      join(import.meta.dirname, "..", "src", "components", "ui", "float.ts"),
      "utf8",
    );
    expect(float).toContain(
      "udc:[box-shadow:var(--udc-popover-shadow,0_4px_6px_-1px_#0000001a,0_2px_4px_-2px_#0000001a)]",
    );
  });
});

describe("tokens.css", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "src", "tokens.css"), "utf8");

  it("re-points the page's tokens inside a panel, each to its float token with the page's as fallback", () => {
    const rule = (sel: string) =>
      (new RegExp(`\\n  ${sel.replace(/[.*>]/g, "\\$&")} \\{([^}]*)\\}`).exec(css)?.[1] ?? "")
        .trim()
        .split(/;\s*/)
        .filter(Boolean);
    expect(rule(".udc-float")).toEqual([
      "--udc-float-border-used: var(--udc-float-border, var(--border))",
      "--udc-float-hover-used: var(--udc-float-hover, var(--hover))",
      "--udc-float-selected-used: var(--udc-float-selected, var(--selected))",
    ]);
    expect(rule(".udc-float > *")).toEqual([
      "--border: var(--udc-float-border-used)",
      "--hover: var(--udc-float-hover-used)",
      "--selected: var(--udc-float-selected-used)",
    ]);
  });

  it("documents the five tokens and declares none of them", () => {
    for (const t of [
      "--udc-float-border",
      "--udc-float-hover",
      "--udc-float-selected",
      "--udc-menu-shadow",
      "--udc-popover-shadow",
    ]) {
      expect(css).toMatch(new RegExp(` \\*   ${t} `));
      // Read only: no rule (outside the comments) sets it.
      const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(code).not.toMatch(new RegExp(`${t}\\s*:`));
    }
  });
});
