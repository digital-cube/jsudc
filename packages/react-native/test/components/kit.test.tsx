// Every primitive of the default kit, rendered in the light and the dark theme: its role and
// label, a touch target of at least 44 dp, and colours from the theme in effect.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StarIcon } from "lucide-react-native";
import { type ReactElement, useEffect } from "react";
import { StyleSheet } from "react-native";
import { defaultNativeUiKit as kit } from "../../src/kit/default";
import { UdcToastProvider, useToast } from "../../src/kit/feedback";
import { MIN_TOUCH } from "../../src/kit/types";
import type { UdcTheme } from "../../src/theme/css";
import { UdcThemeProvider } from "../../src/theme/theme";
import { darkTheme, lightTheme } from "../../src/theme/themes.generated";

const noop = () => {};

/** The touch target of a host element: its min size (or size) plus its hit slop. */
function target(el: { props: Record<string, unknown> }): { h: number; w: number | null } {
  const style = StyleSheet.flatten(el.props.style as never) as Record<string, unknown> | undefined;
  const slop = (el.props.hitSlop ?? {}) as {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };
  const h = Number(style?.minHeight ?? style?.height ?? 0) + (slop.top ?? 0) + (slop.bottom ?? 0);
  const wRaw = style?.minWidth ?? style?.width;
  return { h, w: wRaw === undefined ? null : Number(wRaw) + (slop.left ?? 0) + (slop.right ?? 0) };
}

function expectTarget(el: { props: Record<string, unknown> }) {
  const { h, w } = target(el);
  expect(h).toBeGreaterThanOrEqual(MIN_TOUCH);
  if (w !== null) expect(w).toBeGreaterThanOrEqual(MIN_TOUCH);
}

/** Does any host element under the screen paint `color` (in a style or a prop)? */
function paints(color: string): boolean {
  const json = JSON.stringify(screen.toJSON());
  return json.toLowerCase().includes(`"${color.toLowerCase()}"`);
}

async function renderIn(theme: UdcTheme, ui: ReactElement) {
  await render(<UdcThemeProvider theme={theme}>{ui}</UdcThemeProvider>);
}

/** Shows one toast when it mounts: a toast raised while an overlay is open. */
function ShowsToast({ message }: { message: string }) {
  const toast = useToast();
  useEffect(() => {
    toast.show({ message });
  }, [toast, message]);
  return null;
}

/**
 * Is an element inside the view that is modal for VoiceOver? On iOS `accessibilityViewIsModal`
 * hides that view's siblings from the accessibility tree (VoiceOver, XCTest, Maestro).
 */
function insideModal(el: { parent: unknown; props: Record<string, unknown> }): boolean {
  for (let at: typeof el | null = el; at; at = at.parent as typeof el | null) {
    if (at.props.accessibilityViewIsModal) return true;
  }
  return false;
}

type Node = { parent: Node | null; props: Record<string, unknown> };

/** The nearest element both are inside. */
function meet(a: Node, b: Node): Node | null {
  const above = new Set<Node>();
  for (let at: Node | null = a; at; at = at.parent) above.add(at);
  for (let at: Node | null = b; at; at = at.parent) if (above.has(at)) return at;
  return null;
}

describe.each([
  ["light", lightTheme],
  ["dark", darkTheme],
] as const)("the default kit in the %s theme", (_, theme) => {
  const c = theme.colors;

  it("Button", async () => {
    const onPress = jest.fn();
    await renderIn(theme, <kit.Button label="Save" variant="primary" onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Save" });
    expectTarget(button);
    expect(paints(c.primary)).toBe(true);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("Button, disabled and loading", async () => {
    await renderIn(theme, <kit.Button label="Wait" loading onPress={noop} />);
    expect(screen.getByRole("button", { name: "Wait" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Wait" })).toBeBusy();
  });

  it("IconButton", async () => {
    await renderIn(
      theme,
      <kit.IconButton icon={StarIcon} label="Favourite" selected onPress={noop} />,
    );
    const button = screen.getByRole("button", { name: "Favourite" });
    expectTarget(button);
    expect(button).toBeSelected();
    expect(paints(c.selected)).toBe(true);
  });

  it("TextField", async () => {
    const onChangeText = jest.fn();
    await renderIn(
      theme,
      <kit.TextField
        label="Name"
        value="Acme"
        onChangeText={onChangeText}
        clearable
        error="Required"
      />,
    );
    const input = screen.getByLabelText("Name");
    expect(input).toHaveDisplayValue("Acme");
    expect(screen.getByRole("alert")).toHaveTextContent("Required");
    expect(paints(c.semDanger)).toBe(true);
    const clear = screen.getByRole("button", { name: "Clear" });
    expectTarget(clear);
    await fireEvent.press(clear);
    expect(onChangeText).toHaveBeenCalledWith("");
  });

  it("Switch", async () => {
    const onValueChange = jest.fn();
    await renderIn(
      theme,
      <kit.Switch label="Live updates" value={false} onValueChange={onValueChange} />,
    );
    const sw = screen.getByRole("switch", { name: "Live updates" });
    expectTarget(sw);
    expect(sw).not.toBeChecked();
    await fireEvent.press(sw);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it("Checkbox, checked and mixed", async () => {
    const onChange = jest.fn();
    await renderIn(
      theme,
      <>
        <kit.Checkbox label="All" checked="mixed" onChange={onChange} />
        <kit.Checkbox label="Row 1" checked hideLabel onChange={onChange} />
      </>,
    );
    const all = screen.getByRole("checkbox", { name: "All" });
    expect(all).toBePartiallyChecked();
    const row = screen.getByRole("checkbox", { name: "Row 1" });
    expect(row).toBeChecked();
    expectTarget(row);
    expect(paints(c.primary)).toBe(true);
    await fireEvent.press(all);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("Segmented", async () => {
    const onChange = jest.fn();
    await renderIn(
      theme,
      <kit.Segmented
        label="Paging"
        testID="paging"
        value="pages"
        options={[
          { value: "pages", label: "Pages" },
          { value: "infinite", label: "Infinite" },
        ]}
        onChange={onChange}
      />,
    );
    // The group is not itself focusable (its radios are): asserted by its props.
    expect(screen.getByTestId("paging")).toHaveProp("accessibilityRole", "radiogroup");
    expect(screen.getByTestId("paging")).toHaveProp("accessibilityLabel", "Paging");
    expect(screen.getByRole("radio", { name: "Pages" })).toBeChecked();
    const infinite = screen.getByRole("radio", { name: "Infinite" });
    expectTarget(infinite);
    await fireEvent.press(infinite);
    expect(onChange).toHaveBeenCalledWith("infinite");
  });

  it("Chip, toned and removable", async () => {
    const onRemove = jest.fn();
    await renderIn(
      theme,
      <kit.Chip
        label="Status: open"
        tone="success"
        onPress={noop}
        onRemove={onRemove}
        removeLabel="Remove Status"
      />,
    );
    const chip = screen.getByRole("button", { name: "Status: open" });
    expectTarget(chip);
    expect(paints(c.semSuccessBg)).toBe(true);
    const remove = screen.getByRole("button", { name: "Remove Status" });
    expectTarget(remove);
    await fireEvent.press(remove);
    expect(onRemove).toHaveBeenCalled();
  });

  it("Sheet", async () => {
    const onClose = jest.fn();
    await renderIn(
      theme,
      <kit.Sheet open title="Sort" onClose={onClose}>
        <kit.Button label="Inside" />
      </kit.Sheet>,
    );
    expect(screen.getByRole("header", { name: "Sort" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Inside" })).toBeOnTheScreen();
    expect(paints(c.surfaceRaised)).toBe(true);
    // The handle: a button for screen readers (hint: drag down), a 44 dp target.
    const handle = screen.getByRole("button", { name: "Close" });
    expect(handle).toHaveProp("accessibilityHint", "Drag down to close");
    expectTarget(handle);
    await fireEvent.press(handle);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Sheet: a toast raised while it is open is inside its modal view", async () => {
    await renderIn(
      theme,
      <UdcToastProvider>
        <kit.Sheet open title="Edit" onClose={noop} footer={<kit.Button label="Save" />}>
          <kit.TextField label="Name" value="mine" onChangeText={noop} />
          <ShowsToast message="Row was changed by someone else" />
        </kit.Sheet>
      </UdcToastProvider>,
    );
    const texts = screen.getAllByText("Row was changed by someone else");
    expect(texts.some(insideModal)).toBe(true);
    const dismiss = screen.getAllByRole("button", { name: "Dismiss" });
    expect(dismiss.some(insideModal)).toBe(true);
    // Over the body, not over the footer: Save stays tappable while it shows. The toast meets
    // the body's field below the panel, and the footer's button only at the panel.
    const toast = texts.find(insideModal) as unknown as Node;
    const field = screen.getByText("Name") as unknown as Node;
    const save = screen.getByRole("button", { name: "Save" }) as unknown as Node;
    expect(meet(toast, field)?.props.accessibilityViewIsModal).toBeFalsy();
    expect(meet(toast, save)?.props.accessibilityViewIsModal).toBe(true);
  });

  it("Menu", async () => {
    const onClose = jest.fn();
    const onDelete = jest.fn();
    await renderIn(
      theme,
      <kit.Menu
        open
        title="Row"
        onClose={onClose}
        items={[
          { key: "open", label: "Open", onPress: noop },
          { key: "delete", label: "Delete", destructive: true, onPress: onDelete },
        ]}
      />,
    );
    const del = screen.getByRole("menuitem", { name: "Delete" });
    expectTarget(del);
    expect(paints(c.semDanger)).toBe(true);
    await fireEvent.press(del);
    expect(onDelete).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("Dialog", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await renderIn(
      theme,
      <kit.Dialog
        open
        title="Delete 3 rows?"
        message="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByRole("header", { name: "Delete 3 rows?" })).toBeOnTheScreen();
    expect(screen.getByText("This cannot be undone.")).toBeOnTheScreen();
    expect(paints(c.semDanger)).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).toHaveBeenCalled();
  });

  it("Dialog: a toast raised while it is open is drawn over it, inside its modal view", async () => {
    await renderIn(
      theme,
      <UdcToastProvider>
        <kit.Dialog
          open
          title="Delete?"
          confirmLabel="Delete"
          onConfirm={noop}
          onCancel={noop}
          testID="confirm"
        />
        <ShowsToast message="Could not delete" />
      </UdcToastProvider>,
    );
    expect(screen.getAllByText("Could not delete").some(insideModal)).toBe(true);
    expect(screen.getAllByRole("button", { name: "Dismiss" }).some(insideModal)).toBe(true);
    // The dialog card keeps its role and name.
    const card = screen.getByTestId("confirm");
    expect(card).toHaveProp("accessibilityRole", "alert");
    expect(card).toHaveProp("accessibilityLabel", "Delete?");
  });

  it("Picker, searchable", async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    const cities = [
      "Beograd",
      "Čačak",
      "Niš",
      "Novi Sad",
      "Kragujevac",
      "Subotica",
      "Zrenjanin",
      "Pančevo",
      "Kraljevo",
    ];
    await renderIn(
      theme,
      <kit.Picker
        open
        title="City"
        options={cities.map((v) => ({ value: v, label: v }))}
        value="Niš"
        onSelect={onSelect}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole("radio", { name: "Niš" })).toBeChecked();
    await fireEvent.changeText(screen.getByLabelText("Search"), "cac");
    expect(screen.getByRole("radio", { name: "Čačak" })).toBeOnTheScreen();
    expect(screen.queryByRole("radio", { name: "Beograd" })).not.toBeOnTheScreen();
    const cacak = screen.getByRole("radio", { name: "Čačak" });
    expectTarget(cacak);
    await fireEvent.press(cacak);
    expect(onSelect).toHaveBeenCalledWith("Čačak");
    expect(onClose).toHaveBeenCalled();
  });

  it("Picker opens again with an empty search", async () => {
    const options = ["UTC", "Asia/Tokyo", "Europe/Belgrade"].map((v) => ({ value: v, label: v }));
    const ui = (open: boolean) => (
      <UdcThemeProvider theme={theme}>
        <kit.Picker
          open={open}
          title="Zone"
          options={options}
          searchable
          onSelect={jest.fn()}
          onClose={jest.fn()}
        />
      </UdcThemeProvider>
    );
    const r = await render(ui(true));
    await fireEvent.changeText(screen.getByLabelText("Search"), "UTC");
    expect(screen.queryByRole("radio", { name: "Asia/Tokyo" })).not.toBeOnTheScreen();
    await r.rerender(ui(false));
    await r.rerender(ui(true));
    expect(screen.getByLabelText("Search").props.value).toBe("");
    expect(screen.getByRole("radio", { name: "Asia/Tokyo" })).toBeOnTheScreen();
  });

  it("DatePicker", async () => {
    await renderIn(
      theme,
      <kit.DatePicker label="Due" value={new Date(2026, 10, 30)} onChange={noop} clearable />,
    );
    const field = screen.getByRole("button", { name: /^Due: / });
    expectTarget(field);
    expect(field).toHaveAccessibleName(/2026/);
    expectTarget(screen.getByRole("button", { name: "Clear" }));
  });

  it("Slider", async () => {
    await renderIn(
      theme,
      <kit.Slider label="Zoom" value={3} minimumValue={0} maximumValue={10} onValueChange={noop} />,
    );
    const slider = screen.getByRole("adjustable", { name: "Zoom" });
    expect(slider).toHaveAccessibilityValue({ min: 0, max: 10, now: 3 });
    expectTarget(slider);
  });

  it("Spinner", async () => {
    await renderIn(theme, <kit.Spinner />);
    expect(screen.getByRole("progressbar", { name: "Loading" })).toBeBusy();
    expect(paints(c.primary)).toBe(true);
  });

  it("Skeleton", async () => {
    await renderIn(theme, <kit.Skeleton testID="sk" height={20} />);
    const sk = screen.getByTestId("sk", { includeHiddenElements: true });
    expect(sk).toHaveStyle({ backgroundColor: c.muted, height: 20 });
    expect(sk).not.toBeVisible();
  });

  it("Toaster", async () => {
    const onDismiss = jest.fn();
    const undo = jest.fn();
    await renderIn(
      theme,
      <kit.Toaster
        toasts={[
          { id: "t1", message: "Saved", tone: "success", action: { label: "Undo", onPress: undo } },
        ]}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Saved");
    expect(paints(c.semSuccess)).toBe(true);
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expectTarget(dismiss);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledWith("t1");
  });
});

it("the kit covers every primitive of §7.4", () => {
  expect(Object.keys(kit).sort()).toEqual(
    [
      "Button",
      "IconButton",
      "TextField",
      "Switch",
      "Checkbox",
      "Segmented",
      "Chip",
      "Sheet",
      "Menu",
      "Dialog",
      "Picker",
      "DatePicker",
      "Slider",
      "Spinner",
      "Skeleton",
      "Toaster",
    ].sort(),
  );
});
