// M12: the kit's Sheet — a modal panel at the side of the window on Radix Dialog: opens from the
// trigger, traps the focus and gives it back, Escape and the overlay close, named by its title,
// `side` and the width token on the panel.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  type SheetContentProps,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../src/components/ui/sheet";

function Part({
  description = true,
  ...props
}: Partial<SheetContentProps> & { description?: boolean }) {
  return (
    <Sheet>
      <SheetTrigger data-testid="trigger">Open part</SheetTrigger>
      <SheetContent data-testid="sheet" {...props}>
        <SheetHeader>
          <SheetTitle>Brake pad 4711</SheetTitle>
          {description ? <SheetDescription>Front axle, ceramic</SheetDescription> : null}
        </SheetHeader>
        <SheetBody data-testid="body">
          <input aria-label="Quantity" />
        </SheetBody>
        <SheetFooter>
          <SheetClose data-testid="cancel">Cancel</SheetClose>
          <button type="button">Save</button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function Controlled({ onChange }: { onChange: (open: boolean) => void }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <span data-testid="state">{open ? "open" : "closed"}</span>
      <Sheet
        open={open}
        onOpenChange={(o) => {
          onChange(o);
          setOpen(o);
        }}
      >
        <SheetContent data-testid="sheet">
          <SheetHeader>
            <SheetTitle>Sent mail</SheetTitle>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </>
  );
}

function FromRow({ onCloseAutoFocus }: Pick<SheetContentProps, "onCloseAutoFocus">) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Oil filter
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent data-testid="sheet" onCloseAutoFocus={onCloseAutoFocus}>
          <SheetTitle>Oil filter</SheetTitle>
        </SheetContent>
      </Sheet>
    </>
  );
}

const sheet = () => screen.queryByTestId("sheet");

describe("Sheet", () => {
  it("opens from the trigger as a modal dialog named by its title", async () => {
    const user = userEvent.setup();
    render(<Part />);
    expect(sheet()).toBeNull();
    await user.click(screen.getByTestId("trigger"));
    const dialog = screen.getByRole("dialog", { name: "Brake pad 4711" });
    expect(dialog).toBe(sheet());
    expect(dialog).toHaveAccessibleDescription("Front axle, ceramic");
    expect(screen.getByTestId("trigger")).toHaveAttribute("aria-expanded", "true");
  });

  it("is not described without a SheetDescription, and Radix does not warn", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<Part description={false} />);
    await user.click(screen.getByTestId("trigger"));
    expect(sheet()).not.toHaveAttribute("aria-describedby");
    expect(warn.mock.calls.flat().join(" ")).not.toMatch(/Description/);
    warn.mockRestore();
  });

  it("puts the focus inside and keeps it there on Tab and Shift+Tab", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Outside</button>
        <Part />
      </>,
    );
    await user.click(screen.getByTestId("trigger"));
    const panel = sheet() as HTMLElement;
    expect(panel.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(panel.contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < 6; i++) {
      await user.tab({ shift: true });
      expect(panel.contains(document.activeElement)).toBe(true);
    }
  });

  it("closes on Escape and gives the focus back to the trigger", async () => {
    const user = userEvent.setup();
    render(<Part />);
    await user.click(screen.getByTestId("trigger"));
    await user.keyboard("{Escape}");
    expect(sheet()).toBeNull();
    expect(screen.getByTestId("trigger")).toHaveFocus();
  });

  it("opened by state (no SheetTrigger), gives the focus back to what had it", async () => {
    const user = userEvent.setup();
    render(<FromRow />);
    await user.click(screen.getByRole("button", { name: "Oil filter" }));
    expect(sheet()).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(sheet()).toBeNull();
    expect(screen.getByRole("button", { name: "Oil filter" })).toHaveFocus();
  });

  it("leaves the focus to the host when onCloseAutoFocus prevents it", async () => {
    const user = userEvent.setup();
    render(<FromRow onCloseAutoFocus={(e) => e.preventDefault()} />);
    await user.click(screen.getByRole("button", { name: "Oil filter" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Oil filter" })).not.toHaveFocus();
  });

  it("closes on a click on the overlay, and on SheetClose", async () => {
    const user = userEvent.setup();
    render(<Part />);
    await user.click(screen.getByTestId("trigger"));
    const overlay = document.querySelector("[data-part='sheet-overlay']") as HTMLElement;
    expect(overlay).not.toBeNull();
    await user.click(overlay);
    expect(sheet()).toBeNull();
    expect(screen.getByTestId("trigger")).toHaveFocus();

    await user.click(screen.getByTestId("trigger"));
    await user.click(screen.getByTestId("cancel"));
    expect(sheet()).toBeNull();
  });

  it("has a close button by default, none with showCloseButton={false}", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Part />);
    await user.click(screen.getByTestId("trigger"));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(sheet()).toBeNull();
    unmount();

    render(<Part showCloseButton={false} closeLabel="Zatvori" />);
    await user.click(screen.getByTestId("trigger"));
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Zatvori" })).toBeNull();
  });

  it("names the close button with closeLabel", async () => {
    const user = userEvent.setup();
    render(<Part closeLabel="Zatvori" />);
    await user.click(screen.getByTestId("trigger"));
    expect(screen.getByRole("button", { name: "Zatvori" })).toBeInTheDocument();
  });

  it("side: right by default, left when asked, on the panel and the overlay", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Part />);
    await user.click(screen.getByTestId("trigger"));
    expect(sheet()).toHaveAttribute("data-side", "right");
    expect(sheet()).toHaveClass("udc-sheet", "udc:end-0");
    unmount();

    render(<Part side="left" />);
    await user.click(screen.getByTestId("trigger"));
    expect(sheet()).toHaveAttribute("data-side", "left");
    expect(sheet()).toHaveClass("udc:start-0");
    expect(sheet()).not.toHaveClass("udc:end-0");
  });

  it("reads its width from --udc-sheet-width (min(44rem, 100vw)), --udc-sheet-width-narrow (100%) under 640px", async () => {
    const user = userEvent.setup();
    render(<Part style={{ "--udc-sheet-width": "30rem" } as React.CSSProperties} />);
    await user.click(screen.getByTestId("trigger"));
    const panel = sheet() as HTMLElement;
    expect(panel).toHaveClass(
      "udc:w-[var(--udc-sheet-width,min(44rem,100vw))]",
      "udc:max-sm:w-[var(--udc-sheet-width-narrow,100%)]",
    );
    expect(panel.style.getPropertyValue("--udc-sheet-width")).toBe("30rem");
    // A whole-height column: the header and the footer stay, the body scrolls between them.
    expect(panel).toHaveClass("udc:h-dvh", "udc:flex-col");
    expect(screen.getByTestId("body")).toHaveClass("udc:flex-1", "udc:overflow-y-auto");
  });

  it("P12: the header, the title, the body and the × read their tokens, 0.23.0 as the fallback", async () => {
    const user = userEvent.setup();
    render(<Part />);
    await user.click(screen.getByTestId("trigger"));
    const panel = sheet() as HTMLElement;
    const at = (part: string) => panel.querySelector(`[data-part="${part}"]`) as HTMLElement;
    const cls = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);
    // 0.23.0: gap-1 border-b border-border py-4 ps-5 pe-12, mirrored under dir="rtl".
    expect(cls(at("sheet-header"))).toEqual(
      expect.arrayContaining([
        "udc:gap-[var(--udc-sheet-header-gap,0.25rem)]",
        "udc:[border-bottom:var(--udc-sheet-header-border,1px_solid_var(--border))]",
        "udc:p-[var(--udc-sheet-header-padding,1rem_3rem_1rem_1.25rem)]",
        "udc:rtl:p-[var(--udc-sheet-header-padding,1rem_1.25rem_1rem_3rem)]",
      ]),
    );
    // 15px; the line inherited while unset (no fallback on purpose).
    expect(cls(at("sheet-title"))).toEqual(
      expect.arrayContaining([
        "udc:text-[length:var(--udc-sheet-title-size,15px)]",
        "udc:leading-[var(--udc-sheet-title-line-height)]",
      ]),
    );
    expect(at("sheet-title")).toHaveTextContent("Brake pad 4711");
    expect(at("sheet-description")).toHaveTextContent("Front axle, ceramic");
    // px-5 py-4.
    expect(cls(at("sheet-body"))).toContain("udc:p-[var(--udc-sheet-body-padding,1rem_1.25rem)]");
    // The 24 px × 14 px from the corner: its icon at 18 px, less the 4 px padding.
    const close = at("sheet-close");
    expect(cls(close)).toEqual(
      expect.arrayContaining([
        "udc:top-[calc(var(--udc-sheet-close-inset,1.125rem)-var(--udc-close-padding,0.25rem))]",
        "udc:end-[calc(var(--udc-sheet-close-inset,1.125rem)-var(--udc-close-padding,0.25rem))]",
        "udc:p-[var(--udc-close-padding,0.25rem)]",
        "udc:opacity-[var(--udc-close-opacity,1)]",
        "udc:hover:opacity-100",
        "udc:focus-visible:ring-2",
      ]),
    );
    expect(cls(close.querySelector("svg") as Element)).toContain(
      "udc:size-[var(--udc-close-size,1rem)]",
    );
  });

  it("passes Radix content props through: onOpenAutoFocus, onEscapeKeyDown", async () => {
    const user = userEvent.setup();
    const onEscape = vi.fn((e: KeyboardEvent) => e.preventDefault());
    render(
      <Part
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (screen.getByLabelText("Quantity") as HTMLInputElement).focus();
        }}
        onEscapeKeyDown={onEscape}
      />,
    );
    await user.click(screen.getByTestId("trigger"));
    expect(screen.getByLabelText("Quantity")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalledOnce();
    expect(sheet()).not.toBeNull();
  });

  it("is controlled with open / onOpenChange", async () => {
    const user = userEvent.setup();
    const changes: boolean[] = [];
    render(<Controlled onChange={(o) => changes.push(o)} />);
    expect(sheet()).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(changes).toEqual([false]);
    expect(screen.getByTestId("state")).toHaveTextContent("closed");
    expect(sheet()).toBeNull();
  });

  it("starts open with defaultOpen (uncontrolled)", () => {
    render(
      <Sheet defaultOpen>
        <SheetContent data-testid="sheet">
          <SheetTitle>Part</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Part" })).toBeInTheDocument();
  });
});
