// O4 (TCK3YK7KTE): the kit's Dialog, fields, Button and Label read the `--udc-dialog-*`,
// `--udc-field-*`, `--udc-button-font-size`, `--udc-label-weight` and `--udc-required-color`
// tokens, each with 0.22.0's value as its fallback. jsdom computes no Tailwind: here the classes
// (and that each fallback is the value of the utility it replaced); the computed look, with
// and without the tokens, is the Cypress spec's (dialog-tokens.cy.ts).
import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../src/components/ui/dialog";
import { Input, inputClass, NativeSelect } from "../src/components/ui/input";
import { Label } from "../src/components/ui/label";
import { Select } from "../src/components/ui/select";
import { SEARCH_INPUT } from "../src/data-view/toolbarTokens";
import { cn } from "../src/lib/utils";

const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

/** `udc:h-[var(--udc-x,2rem)]` → `{ "h --udc-x": "2rem" }`, for every plain token class. */
function tokensOf(el: Element | string): Record<string, string> {
  const out: Record<string, string> = {};
  const list = typeof el === "string" ? el.split(/\s+/) : classes(el);
  for (const c of list) {
    const m =
      /^udc:([\w-]+?|\[[\w-]+):?(?:-\[|:)(?:(?:color|length|number|shadow):)?var\((--udc-[\w-]+),(.*)\)\]$/.exec(
        c,
      );
    if (!m) continue;
    out[`${(m[1] as string).replace(/^\[/, "")} ${m[2]}`] = m[3] as string;
  }
  return out;
}

function openDialog(content: React.ReactNode) {
  render(<Dialog open>{content}</Dialog>);
  return {
    panel: document.querySelector('[data-part="dialog"]') as HTMLElement,
    part: (name: string) => document.querySelector(`[data-part="dialog-${name}"]`) as HTMLElement,
  };
}

describe("Dialog tokens", () => {
  it("the panel, the overlay, the header and the title read their tokens, 0.22.0 as the fallback", () => {
    const { panel, part } = openDialog(
      <DialogContent title="New user" description="Add a member of the team.">
        <DialogBody>body</DialogBody>
        <DialogFooter>
          <Button>Cancel</Button>
        </DialogFooter>
      </DialogContent>,
    );
    // max-w-md (28rem), rounded-xl, shadow-2xl at 15% / 50% in .dark.
    expect(tokensOf(panel)).toEqual({
      "max-w --udc-dialog-width": "28rem",
      "rounded --udc-dialog-radius": "calc(var(--radius)*1.5)",
      "box-shadow --udc-dialog-shadow": "0_25px_50px_-12px_oklab(0_0_0/0.15)",
    });
    expect(classes(panel)).toContain(
      "udc:dark:[box-shadow:var(--udc-dialog-shadow,0_25px_50px_-12px_oklab(0_0_0/0.5))]",
    );
    // bg-black/35, 55% in .dark.
    const overlay = part("overlay");
    expect(tokensOf(overlay)).toEqual({ "bg --udc-dialog-overlay": "oklab(0_0_0/0.35)" });
    expect(classes(overlay)).toContain(
      "udc:dark:bg-[color:var(--udc-dialog-overlay,oklab(0_0_0/0.55))]",
    );
    // px-5 pt-4 pb-3.
    expect(tokensOf(part("header"))).toEqual({
      "px --udc-dialog-padding": "1.25rem",
      "pt --udc-dialog-padding": "1rem",
      "pb --udc-dialog-gap": "0.75rem",
    });
    // 15px / font-semibold, the description 13px.
    expect(tokensOf(part("title"))).toEqual({
      "text --udc-dialog-title-size": "15px",
      "font --udc-dialog-title-weight": "600",
    });
    expect(part("title")).toHaveTextContent("New user");
    // mt-1 (P3: --udc-dialog-header-gap), 13px.
    expect(tokensOf(part("description"))).toEqual({
      "mt --udc-dialog-header-gap": "0.25rem",
      "text --udc-dialog-description-size": "13px",
    });
    expect(panel).toHaveAttribute("aria-describedby", part("description").id);
  });

  it("the close button's margins are 0.22.0's while unset: 0 and -6 px", () => {
    const { part } = openDialog(<DialogContent title="t" />);
    const close = part("close");
    expect(close).toHaveAccessibleName("Close");
    const mt = classes(close).find((c) => c.startsWith("udc:mt-")) as string;
    const mr = classes(close).find((c) => c.startsWith("udc:mr-")) as string;
    // Unset: (pt + 4px) - pt - 4px = 0; (px - 2px) - px - 4px = -6px, whatever the padding is.
    expect(mt).toBe(
      "udc:mt-[calc(var(--udc-dialog-close-inset,calc(var(--udc-dialog-padding,1rem)+0.25rem))-var(--udc-dialog-padding,1rem)-var(--udc-close-padding,0.25rem))]",
    );
    expect(mr).toBe(
      "udc:mr-[calc(var(--udc-dialog-close-inset,calc(var(--udc-dialog-padding,1.25rem)-0.125rem))-var(--udc-dialog-padding,1.25rem)-var(--udc-close-padding,0.25rem))]",
    );
  });

  it("P2: the panel's width is the window's less --udc-dialog-inset at each side (1rem)", () => {
    const { panel } = openDialog(<DialogContent title="t" />);
    // 0.23.0's w-[calc(100vw-2rem)], now read from the inset.
    expect(classes(panel)).toContain("udc:w-[calc(100vw-2*var(--udc-dialog-inset,1rem))]");
    expect(classes(panel).filter((c) => c.startsWith("udc:w-"))).toHaveLength(1);
  });

  it("P3: the title's line has no fallback (inherited while unset), the header gap 0.25rem", () => {
    const { part } = openDialog(<DialogContent title="t" description="d" />);
    // No fallback on purpose: an unset token leaves the inherited line, as in 0.23.0.
    expect(classes(part("title"))).toContain("udc:leading-[var(--udc-dialog-title-line-height)]");
    expect(classes(part("description"))).not.toContain("udc:mt-1");
  });

  it("P12: the × reads the shared --udc-close-* tokens, 0.23.0's look as the fallback", () => {
    const { part } = openDialog(<DialogContent title="t" />);
    const close = part("close");
    // p-1, opacity 1 (1 on hover / focus), hover:bg-hover, size-4; the focus ring stays.
    expect(tokensOf(close)).toEqual({
      "p --udc-close-padding": "0.25rem",
      "opacity --udc-close-opacity": "1",
    });
    expect(classes(close)).toEqual(
      expect.arrayContaining([
        "udc:hover:bg-[color:var(--udc-close-hover-bg,var(--hover))]",
        "udc:hover:opacity-100",
        "udc:focus-visible:opacity-100",
        "udc:focus-visible:ring-2",
        "udc:focus-visible:ring-ring",
      ]),
    );
    expect(tokensOf(close.querySelector("svg") as Element)).toEqual({
      "size --udc-close-size": "1rem",
    });
  });

  it("the body and the footer: their insets, the footer's band and line", () => {
    const { part } = openDialog(
      <DialogContent title="t">
        <DialogBody>body</DialogBody>
        <DialogFooter>foot</DialogFooter>
      </DialogContent>,
    );
    // px-5 pb-4: 16 px under the body, also when it is the last part.
    expect(tokensOf(part("body"))).toEqual({
      "px --udc-dialog-padding": "1.25rem",
      "pb --udc-dialog-gap": "1rem",
    });
    expect(classes(part("body"))).toContain("udc:last:pb-[var(--udc-dialog-padding,1rem)]");
    // border-t border-border bg-muted/50 px-5 py-3, rounded-b-xl.
    expect(tokensOf(part("footer"))).toEqual({
      "rounded-b --udc-dialog-radius": "calc(var(--radius)*1.5)",
      "border-top --udc-dialog-footer-border": "1px_solid_var(--border)",
      "bg --udc-dialog-footer-bg": "color-mix(in_oklab,var(--muted)_50%,transparent)",
      "px --udc-dialog-padding": "1.25rem",
      "pt --udc-dialog-footer-inset": "0.75rem",
      "pb --udc-dialog-padding": "0.75rem",
    });
  });

  it("DialogFooter stack: unset a row as in 0.23.0; narrow / always a reversed column of full-width buttons", () => {
    const { part } = openDialog(
      <DialogContent title="t">
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">Save</Button>
        </DialogFooter>
      </DialogContent>,
    );
    const row = part("footer");
    expect(row).not.toHaveAttribute("data-stack");
    expect(classes(row)).toEqual(expect.arrayContaining(["udc:flex", "udc:items-center"]));
    expect(classes(row).filter((c) => /flex-col|items-stretch/.test(c))).toEqual([]);
    cleanup();

    const always = openDialog(
      <DialogContent title="t">
        <DialogFooter stack="always">
          <Button>Cancel</Button>
          <Button variant="primary">Save</Button>
        </DialogFooter>
      </DialogContent>,
    ).part("footer");
    expect(always).toHaveAttribute("data-stack", "always");
    expect(classes(always)).toEqual(
      expect.arrayContaining(["udc:flex-col-reverse", "udc:items-stretch"]),
    );
    // items-stretch replaces items-center (twMerge): each button the footer's width.
    expect(classes(always)).not.toContain("udc:items-center");
    // The DOM order stays: Cancel first (the primary is drawn on top).
    expect([...always.children].map((b) => b.textContent)).toEqual(["Cancel", "Save"]);
    cleanup();

    const narrow = openDialog(
      <DialogContent title="t">
        <DialogFooter stack="narrow" />
      </DialogContent>,
    ).part("footer");
    expect(narrow).toHaveAttribute("data-stack", "narrow");
    expect(classes(narrow)).toEqual(
      expect.arrayContaining([
        "udc:items-center",
        "udc:max-sm:flex-col-reverse",
        "udc:max-sm:items-stretch",
      ]),
    );
    expect(classes(narrow)).not.toContain("udc:flex-col-reverse");
  });

  it("a className still wins over the width token", () => {
    const { panel } = openDialog(<DialogContent title="t" className="udc:max-w-lg" />);
    expect(classes(panel)).toContain("udc:max-w-lg");
    expect(classes(panel).filter((c) => c.startsWith("udc:max-w-"))).toEqual(["udc:max-w-lg"]);
  });
});

describe("Field tokens", () => {
  // h-8, text-[13px], rounded-md, border-input, px-2.5 (no vertical padding), shadow-xs.
  const FALLBACKS = {
    "h --udc-field-height": "2rem",
    "text --udc-field-font-size": "13px",
    "rounded --udc-field-radius": "calc(var(--radius)*0.75)",
    "border --udc-field-border": "var(--input)",
    "p --udc-field-padding": "0_0.625rem",
    "shadow --udc-field-shadow": "0_1px_2px_0_#0000000d",
  };

  it("Input, NativeSelect, inputClass and the Select trigger read the same tokens", () => {
    render(
      <>
        <Input data-testid="input" />
        <NativeSelect data-testid="native">
          <option>a</option>
        </NativeSelect>
        <Select
          data-testid="select"
          value={undefined}
          onValueChange={() => {}}
          options={[{ value: "a", label: "A" }]}
        />
      </>,
    );
    for (const id of ["input", "native", "select"]) {
      expect(tokensOf(screen.getByTestId(id)), id).toEqual(FALLBACKS);
    }
    expect(tokensOf(inputClass)).toEqual(FALLBACKS);
    // The native select keeps its room for the chevron after the padding.
    expect(classes(screen.getByTestId("native"))).toContain("udc:pr-7");
  });

  it("a className still replaces one of them (a 28 px input in a filter panel)", () => {
    render(<Input data-testid="input" className="udc:h-7 udc:text-xs" />);
    const t = tokensOf(screen.getByTestId("input"));
    expect(t["h --udc-field-height"]).toBeUndefined();
    expect(t["text --udc-field-font-size"]).toBeUndefined();
    expect(classes(screen.getByTestId("input"))).toEqual(
      expect.arrayContaining(["udc:h-7", "udc:text-xs"]),
    );
  });

  it("the toolbar's search keeps its own tokens: no field token reaches it", () => {
    // As SearchBox merges them: its `p-0 pr-8` first, then SEARCH_INPUT.
    const merged = cn(inputClass, cn("udc:p-0 udc:pr-8", SEARCH_INPUT));
    expect(Object.keys(tokensOf(merged)).filter((k) => k.includes("--udc-field-"))).toEqual([]);
    expect(merged.split(" ")).toEqual(expect.arrayContaining(["udc:p-0", "udc:pr-8"]));
  });
});

describe("Button: lg and --udc-button-font-size", () => {
  it("lg is 36 px with padding 8 / 16; every size reads the font token with its own size", () => {
    render(
      <>
        <Button size="sm">sm</Button>
        <Button size="md">md</Button>
        <Button size="lg">lg</Button>
      </>,
    );
    const lg = screen.getByRole("button", { name: "lg" });
    expect(classes(lg)).toEqual(
      expect.arrayContaining(["udc:h-9", "udc:px-4", "udc:py-2", "udc:font-medium"]),
    );
    // P4: every size's corners and the outline's line read their tokens too.
    const outline = {
      "rounded --udc-button-radius": "calc(var(--radius)*0.75)",
      "border --udc-button-border":
        "color-mix(in_oklab,var(--color-border-strong)_80%,transparent)",
    };
    expect(tokensOf(lg)).toEqual({ "text --udc-button-font-size": "13px", ...outline });
    expect(tokensOf(screen.getByRole("button", { name: "md" }))).toEqual({
      "text --udc-button-font-size": "13px",
      ...outline,
    });
    // text-xs was 12 px on a 16 px line: the line is kept.
    const sm = screen.getByRole("button", { name: "sm" });
    expect(tokensOf(sm)).toEqual({ "text --udc-button-font-size": "0.75rem", ...outline });
    expect(classes(sm)).toContain("udc:leading-4");
  });
});

describe("Label", () => {
  it("12 px, --udc-label-weight [500], a hidden red * when required", () => {
    render(
      <>
        <Label htmlFor="name" required>
          Name
        </Label>
        <input id="name" required />
        <Label htmlFor="mail">Email</Label>
        <input id="mail" />
      </>,
    );
    const [name, mail] = document.querySelectorAll('[data-part="label"]') as unknown as [
      HTMLElement,
      HTMLElement,
    ];
    expect(name.tagName).toBe("LABEL");
    expect(classes(name)).toContain("udc:text-xs");
    expect(tokensOf(name)).toEqual({ "font --udc-label-weight": "500" });
    const star = name.querySelector('[data-part="label-required"]') as HTMLElement;
    expect(star).toHaveTextContent("*");
    expect(star).toHaveAttribute("aria-hidden", "true");
    expect(tokensOf(star)).toEqual({ "text --udc-required-color": "var(--sem-danger)" });
    // The field is named by the text alone; the * is not read.
    expect(screen.getByRole("textbox", { name: "Name" })).toBeRequired();
    expect(mail.querySelector('[data-part="label-required"]')).toBeNull();
  });
});
