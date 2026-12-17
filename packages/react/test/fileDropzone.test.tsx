// M14: the kit's FileDropzone — a real <input type="file"> behind one button, a drop on the
// zone, refusals by type / size / count reported through onReject, the picked files listed
// with their size and a remove button, the error tied to the button.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  FileDropzone,
  type FileDropzoneProps,
  type FileRejection,
  fileMatchesAccept,
} from "../src/components/ui/file-dropzone";
import { UdcI18nProvider } from "../src/i18n/i18n";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const file = (name: string, type = XLSX, bytes = 10) =>
  new File(["x".repeat(bytes)], name, { type, lastModified: 1 });

/** A host holding the value, as the component is controlled. */
function Host({
  initial = [],
  onChangeSpy,
  ...props
}: Partial<FileDropzoneProps> & { initial?: File[]; onChangeSpy?: (f: File[]) => void }) {
  const [value, setValue] = useState<readonly File[]>(initial);
  return (
    <FileDropzone
      data-testid="zone"
      {...props}
      value={value}
      onChange={(next) => {
        onChangeSpy?.(next);
        setValue(next);
      }}
    />
  );
}

const zone = () => screen.getByTestId("zone");
const input = () =>
  zone().querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;
const trigger = () => within(zone()).getByRole("button", { name: /drag/i });
const names = () =>
  [...zone().querySelectorAll('[data-part="file-dropzone-name"]')].map((n) => n.textContent);
/** userEvent without its own `accept` filter: the component's check is what is under test. */
const setup = () => userEvent.setup({ applyAccept: false });

function drop(target: HTMLElement, files: File[]) {
  const dataTransfer = { files, types: ["Files"], dropEffect: "none" };
  fireEvent.dragEnter(target, { dataTransfer });
  fireEvent.dragOver(target, { dataTransfer });
  fireEvent.drop(target, { dataTransfer });
}

describe("FileDropzone", () => {
  it("is one button with the prompt and the accepted types; idle", () => {
    render(<Host accept=".xlsx,.xls" maxSize={5 * 1024 * 1024} />);
    const button = trigger();
    expect(button).toHaveAccessibleName("Drag a file here or click to choose");
    expect(button).toHaveAccessibleDescription("Accepted: .xlsx, .xls · Max. 5 MB");
    expect(zone()).toHaveAttribute("data-state", "idle");
    expect(zone()).toHaveAttribute("data-part", "file-dropzone");
    expect(input()).toHaveAttribute("accept", ".xlsx,.xls");
    expect(input()).not.toHaveAttribute("multiple");
    expect(input().tabIndex).toBe(-1);
    // The one tab stop of an empty zone is the button.
    const focusable = zone().querySelectorAll("button, input:not([tabindex='-1'])");
    expect(focusable).toHaveLength(1);
  });

  it("opens the picker from the button by a click, Enter and Space", async () => {
    const user = setup();
    render(<Host />);
    const click = vi.spyOn(input(), "click");
    await user.click(trigger());
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(click).toHaveBeenCalledTimes(3);
  });

  it("takes a file picked through the input and lists its name and size", async () => {
    const user = setup();
    const spy = vi.fn();
    render(<Host onChangeSpy={spy} />);
    const parts = file("parts.xlsx", XLSX, 1536);
    await user.upload(input(), parts);
    expect(spy).toHaveBeenCalledWith([parts]);
    expect(names()).toEqual(["parts.xlsx"]);
    expect(zone().querySelector('[data-part="file-dropzone-size"]')).toHaveTextContent("1.5 KB");
    expect(zone()).toHaveAttribute("data-state", "has-file");
    expect(screen.getByRole("list", { name: "Chosen files" })).toBeInTheDocument();
    // The input is emptied, so picking the same file again fires a change.
    expect(input().value).toBe("");
  });

  it("formats the size in the locale and words the prompt in it", async () => {
    const user = setup();
    render(
      <UdcI18nProvider locale="de" htmlLang={false}>
        <Host />
      </UdcI18nProvider>,
    );
    await user.upload(input(), file("teile.xlsx", XLSX, 1536));
    expect(zone().querySelector('[data-part="file-dropzone-size"]')).toHaveTextContent("1,5 KB");
    expect(
      within(zone()).getByRole("button", {
        name: "Datei hierher ziehen oder klicken, um sie auszuwählen",
      }),
    ).toBeInTheDocument();
    expect(
      within(zone()).getByRole("button", { name: "teile.xlsx entfernen" }),
    ).toBeInTheDocument();
  });

  it("takes files dropped on the zone, marking it while they are over it", () => {
    const spy = vi.fn();
    render(<Host multiple onChangeSpy={spy} />);
    const a = file("a.xlsx");
    const b = file("b.xlsx");
    const dataTransfer = { files: [a, b], types: ["Files"], dropEffect: "none" };
    fireEvent.dragEnter(zone(), { dataTransfer });
    fireEvent.dragOver(zone(), { dataTransfer });
    expect(zone()).toHaveAttribute("data-state", "drag-over");
    expect(zone()).toHaveAttribute("data-drag-over");
    fireEvent.drop(zone(), { dataTransfer });
    expect(spy).toHaveBeenCalledWith([a, b]);
    expect(names()).toEqual(["a.xlsx", "b.xlsx"]);
    expect(zone()).toHaveAttribute("data-state", "has-file");
    expect(zone()).not.toHaveAttribute("data-drag-over");
  });

  it("leaves drag-over when the drag leaves the zone, not when it crosses a child", () => {
    render(<Host />);
    const button = trigger();
    const dataTransfer = { files: [], types: ["Files"] };
    fireEvent.dragEnter(zone(), { dataTransfer });
    fireEvent.dragEnter(button, { dataTransfer });
    fireEvent.dragLeave(zone(), { dataTransfer });
    expect(zone()).toHaveAttribute("data-state", "drag-over");
    // The prompt says where to let go while the files are over the zone.
    expect(button).toHaveAccessibleName("Drop here");
    fireEvent.dragLeave(button, { dataTransfer });
    expect(zone()).toHaveAttribute("data-state", "idle");
  });

  it("ignores a drag that carries no files (text, a link)", () => {
    render(<Host />);
    fireEvent.dragEnter(zone(), { dataTransfer: { files: [], types: ["text/plain"] } });
    expect(zone()).toHaveAttribute("data-state", "idle");
  });

  it("refuses a file of another type: not added, reported, a built-in message", async () => {
    const user = setup();
    const onReject = vi.fn();
    const spy = vi.fn();
    render(<Host accept=".xlsx,.xls" onReject={onReject} onChangeSpy={spy} />);
    const pdf = file("notes.pdf", "application/pdf");
    await user.upload(input(), pdf);
    expect(spy).not.toHaveBeenCalled();
    expect(onReject).toHaveBeenCalledWith([{ file: pdf, reason: "type" }]);
    expect(zone()).toHaveAttribute("data-state", "error");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("“notes.pdf” is not an accepted type.");
    expect(trigger()).toHaveAttribute("aria-invalid", "true");
    expect(trigger()).toHaveAccessibleDescription(
      "Accepted: .xlsx, .xls “notes.pdf” is not an accepted type.",
    );
    // A good file afterwards clears the message.
    await user.upload(input(), file("parts.xlsx"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(trigger()).not.toHaveAttribute("aria-invalid");
    expect(zone()).toHaveAttribute("data-state", "has-file");
  });

  it("refuses a file over maxSize", () => {
    const onReject = vi.fn();
    render(<Host maxSize={1024} onReject={onReject} />);
    const big = file("big.xlsx", XLSX, 2048);
    drop(zone(), [big]);
    expect(onReject).toHaveBeenCalledWith([{ file: big, reason: "size" }]);
    expect(names()).toEqual([]);
    expect(screen.getByRole("alert")).toHaveTextContent("“big.xlsx” is larger than 1 KB.");
  });

  it("takes one file when multiple is off: the first good one, the rest refused by count", () => {
    const onReject = vi.fn<(r: FileRejection[]) => void>();
    render(<Host accept=".xlsx" onReject={onReject} />);
    const pdf = file("a.pdf", "application/pdf");
    const one = file("one.xlsx");
    const two = file("two.xlsx");
    drop(zone(), [pdf, one, two]);
    expect(names()).toEqual(["one.xlsx"]);
    expect(onReject).toHaveBeenCalledWith([
      { file: pdf, reason: "type" },
      { file: two, reason: "count" },
    ]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "“a.pdf” is not an accepted type. Only 1 file can be chosen.",
    );
  });

  it("replaces the file when multiple is off and another is picked", async () => {
    const user = setup();
    render(<Host initial={[file("old.xlsx")]} />);
    await user.upload(input(), file("new.xlsx"));
    expect(names()).toEqual(["new.xlsx"]);
  });

  it("adds to the list with multiple, skips a file already there, refuses past maxFiles", () => {
    const onReject = vi.fn();
    const a = file("a.xlsx");
    render(<Host multiple maxFiles={2} initial={[a]} onReject={onReject} />);
    expect(input()).toHaveAttribute("multiple");
    const b = file("b.xlsx");
    const c = file("c.xlsx");
    drop(zone(), [file("a.xlsx"), b, c]);
    expect(names()).toEqual(["a.xlsx", "b.xlsx"]);
    expect(onReject).toHaveBeenCalledWith([{ file: c, reason: "count" }]);
    expect(screen.getByRole("alert")).toHaveTextContent("At most 2 files can be chosen.");
  });

  it("removes a file by its button and gives the focus back to the zone", async () => {
    const user = setup();
    const spy = vi.fn();
    const a = file("a.xlsx");
    const b = file("b.xlsx");
    render(<Host multiple initial={[a, b]} onChangeSpy={spy} />);
    await user.click(within(zone()).getByRole("button", { name: "Remove a.xlsx" }));
    expect(spy).toHaveBeenCalledWith([b]);
    expect(names()).toEqual(["b.xlsx"]);
    expect(trigger()).toHaveFocus();
  });

  it("shows the host's error over its own, tied to the button", async () => {
    const user = setup();
    const { rerender } = render(
      <FileDropzone value={[]} onChange={() => {}} accept=".xlsx" data-testid="zone" />,
    );
    await user.upload(input(), file("x.pdf", "application/pdf"));
    rerender(
      <FileDropzone
        value={[]}
        onChange={() => {}}
        accept=".xlsx"
        data-testid="zone"
        error="The server could not read row 12."
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The server could not read row 12.");
    expect(screen.getByRole("alert")).not.toHaveTextContent("x.pdf");
    expect(trigger()).toHaveAttribute("aria-invalid", "true");
    expect(trigger().getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id);
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(zone()).toHaveAttribute("data-state", "error");
  });

  it("does nothing when disabled", async () => {
    const user = setup();
    const spy = vi.fn();
    render(<Host disabled initial={[file("a.xlsx")]} onChangeSpy={spy} />);
    expect(zone()).toHaveAttribute("data-disabled");
    expect(trigger()).toBeDisabled();
    expect(input()).toBeDisabled();
    expect(within(zone()).getByRole("button", { name: "Remove a.xlsx" })).toBeDisabled();
    await user.upload(input(), file("b.xlsx"));
    drop(zone(), [file("c.xlsx")]);
    expect(zone()).not.toHaveAttribute("data-drag-over");
    expect(spy).not.toHaveBeenCalled();
  });

  it("draws the host's idle content, as a node or from the render prop", () => {
    const seen: unknown[] = [];
    const { rerender } = render(
      <FileDropzone value={[]} onChange={() => {}} data-testid="zone">
        <span>Import parts</span>
      </FileDropzone>,
    );
    expect(within(zone()).getByRole("button", { name: "Import parts" })).toBeInTheDocument();
    rerender(
      <FileDropzone value={[]} onChange={() => {}} accept=".csv" data-testid="zone">
        {(state): ReactNode => {
          seen.push(state);
          return <span>{state.dragOver ? "Let go" : "Drop a CSV"}</span>;
        }}
      </FileDropzone>,
    );
    expect(within(zone()).getByRole("button", { name: "Drop a CSV" })).toBeInTheDocument();
    expect(seen.at(-1)).toMatchObject({ dragOver: false, disabled: false, multiple: false });
    expect((seen.at(-1) as { hint: string }).hint).toBe("Accepted: .csv");
  });

  it("runs a host's own drag handlers on the zone, and its own after them", () => {
    const onDrop = vi.fn();
    const onDragOver = vi.fn();
    const spy = vi.fn();
    render(<Host onDrop={onDrop} onDragOver={onDragOver} onChangeSpy={spy} />);
    const a = file("a.xlsx");
    drop(zone(), [a]);
    expect(onDragOver).toHaveBeenCalled();
    expect(onDrop).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith([a]);
  });

  it("passes aria-label to the button", () => {
    render(
      <FileDropzone value={[]} onChange={() => {}} aria-label="Parts file" data-testid="zone" />,
    );
    expect(within(zone()).getByRole("button", { name: "Parts file" })).toBeInTheDocument();
    expect(zone()).not.toHaveAttribute("aria-label");
  });

  describe("a drop outside the zone", () => {
    const outside = (init: { types: string[] }) => {
      const over = new Event("dragover", { bubbles: true, cancelable: true });
      const dropped = new Event("drop", { bubbles: true, cancelable: true });
      Object.assign(over, { dataTransfer: { ...init, dropEffect: "copy" } });
      Object.assign(dropped, { dataTransfer: init });
      act(() => {
        document.body.dispatchEvent(over);
        document.body.dispatchEvent(dropped);
      });
      return { over, dropped };
    };

    it("does not open the file while the zone is mounted", () => {
      const { unmount } = render(<Host />);
      const { over, dropped } = outside({ types: ["Files"] });
      expect(over.defaultPrevented).toBe(true);
      expect((over as unknown as { dataTransfer: DataTransfer }).dataTransfer.dropEffect).toBe(
        "none",
      );
      expect(dropped.defaultPrevented).toBe(true);
      unmount();
      const after = outside({ types: ["Files"] });
      expect(after.dropped.defaultPrevented).toBe(false);
    });

    it("leaves drags without files alone, and preventDocumentDrop={false} leaves all", () => {
      const { rerender } = render(<Host />);
      expect(outside({ types: ["text/plain"] }).dropped.defaultPrevented).toBe(false);
      rerender(<Host preventDocumentDrop={false} />);
      expect(outside({ types: ["Files"] }).dropped.defaultPrevented).toBe(false);
    });
  });
});

describe("fileMatchesAccept", () => {
  it.each([
    ["", "a.pdf", "application/pdf", true],
    [".xlsx,.xls", "PARTS.XLSX", "", true],
    [".xlsx, .xls", "parts.xls", "application/vnd.ms-excel", true],
    [".xlsx,.xls", "parts.csv", "text/csv", false],
    ["image/*", "a.png", "image/png", true],
    ["image/*", "a.png", "", false],
    ["text/csv", "a.csv", "TEXT/CSV", true],
    ["text/csv,.txt", "a.txt", "text/plain", true],
  ])("%j, %s (%s): %s", (accept, name, type, expected) => {
    expect(fileMatchesAccept(new File([], name, { type }), accept)).toBe(expected);
  });
});
