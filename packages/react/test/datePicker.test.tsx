// J7: the kit's DatePicker and DateRangePicker — what the trigger shows, the grid's labels, the
// keyboard, focus back on the trigger, min / max, clear, a range, the kit slots, and the table's
// inline date editor with the popover (Enter commits, Esc cancels, Tab moves on).
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DatePicker, type DateRange, DateRangePicker, type UiKit } from "../src";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { CellEditor, type CommitReason, type EditorRaw } from "../src/table/CellEditor";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import { resolveUiKit, UdcUiProvider, useUiKit } from "../src/ui-kit/context";
import { defaultUiKit } from "../src/ui-kit/default";
import { calendarOf, pickRange } from "./datePick";
import { stubKit } from "./stubKit";

// Today is Friday 11 December 2026 at noon in Belgrade.
const NOW = Date.UTC(2026, 11, 11, 11);

function Wrap({ children, locale = "en" }: { children: ReactNode; locale?: string }) {
  return (
    <UdcI18nProvider locale={locale} htmlLang={false}>
      <TimezoneProvider zone="Europe/Belgrade">
        <UdcClockProvider now={() => NOW}>{children}</UdcClockProvider>
      </TimezoneProvider>
    </UdcI18nProvider>
  );
}

function Single({
  initial = null,
  onChange,
  ...rest
}: Partial<Parameters<typeof DatePicker>[0]> & { initial?: string | null }) {
  const [v, setV] = useState<string | null>(initial);
  return (
    <DatePicker
      data-testid="dp"
      {...rest}
      value={v}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
    />
  );
}

function Range({ onChange }: { onChange: (r: DateRange | null) => void }) {
  const [v, setV] = useState<DateRange | null>(null);
  return (
    <DateRangePicker
      data-testid="dr"
      format="DD/MM/YYYY"
      value={v}
      onChange={(r) => {
        setV(r);
        onChange(r);
      }}
    />
  );
}

function Probe() {
  const { DatePicker: P } = useUiKit();
  return <P data-testid="dp" value="2026-12-11" onChange={() => {}} />;
}

function Editor({
  onCommit,
  onCancel,
}: {
  onCommit: (raw: EditorRaw, reason: CommitReason) => void;
  onCancel: () => void;
}) {
  return (
    <Wrap>
      <button type="button" data-testid="outside">
        outside
      </button>
      <CellEditor
        def={{ type: "date" }}
        initial="2026-12-11"
        saving={false}
        error={null}
        onCommit={onCommit}
        onCancel={onCancel}
      />
    </Wrap>
  );
}

const focused = () => document.activeElement as HTMLElement | null;
const day = (iso: string) =>
  calendarOf("dp").querySelector<HTMLElement>(`button[data-date="${iso}"]:not([data-outside])`);

describe("DatePicker: the trigger", () => {
  it("shows the placeholder, then the value in the pattern whatever the browser's locale", () => {
    const { rerender } = render(
      <Wrap>
        <DatePicker data-testid="dp" value={null} onChange={() => {}} />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveTextContent("Pick a day");
    expect(screen.getByTestId("dp")).toHaveAttribute("data-empty");
    rerender(
      <Wrap>
        <DatePicker data-testid="dp" value="2026-12-11" format="DD/MM/YYYY" onChange={() => {}} />
      </Wrap>,
    );
    // en is en-US here: the browser's own format would be 12/11/2026.
    expect(screen.getByTestId("dp")).toHaveTextContent("11/12/2026");
    rerender(
      <Wrap>
        <DatePicker data-testid="dp" value="2026-12-11" onChange={() => {}} />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveTextContent("Dec 11, 2026");
  });

  it("the placeholder is translated, and a host's placeholder wins", () => {
    render(
      <Wrap locale="sr">
        <DatePicker data-testid="dp" value={null} onChange={() => {}} />
        <DatePicker data-testid="dp2" value={null} placeholder="Rok" onChange={() => {}} />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveTextContent("Izaberi dan");
    expect(screen.getByTestId("dp2")).toHaveTextContent("Rok");
  });

  it("works without any provider (English, the default kit)", () => {
    render(<DatePicker data-testid="dp" value="2026-12-11" onChange={() => {}} />);
    expect(screen.getByTestId("dp")).toHaveTextContent("Dec 11, 2026");
  });

  it("clears with the clear control, which is there only with a value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" clearable onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    expect(focused()).toBe(screen.getByTestId("dp"));
  });

  it("disabled: the trigger does not open", () => {
    render(
      <Wrap>
        <Single disabled />
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toBeDisabled();
  });
});

describe("DatePicker: the grid", () => {
  it("a grid labelled by the month's live heading, weekdays from Intl, Monday first in de", async () => {
    const user = userEvent.setup();
    render(
      <Wrap locale="de">
        <Single initial="2026-12-11" />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    const panel = calendarOf("dp");
    expect(panel).toHaveAttribute("aria-label", "Datum auswählen");
    const grid = within(panel).getByRole("grid");
    const heading = within(panel).getByRole("heading");
    expect(heading).toHaveTextContent("Dezember 2026");
    expect(heading).toHaveAttribute("aria-live", "polite");
    expect(grid).toHaveAttribute("aria-labelledby", heading.id);
    const headers = within(grid).getAllByRole("columnheader");
    expect(headers[0]).toHaveTextContent("Montag");
    expect(headers[6]).toHaveTextContent("Sonntag");
  });

  it("en-US starts on Sunday from the locale; weekStartsOn overrides it", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <DatePicker data-testid="dp" value={null} onChange={() => {}} />
        <DatePicker data-testid="dp1" value={null} weekStartsOn={1} onChange={() => {}} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    expect(within(calendarOf("dp")).getAllByRole("columnheader")[0]).toHaveTextContent("Sunday");
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("dp1"));
    expect(within(calendarOf("dp1")).getAllByRole("columnheader")[0]).toHaveTextContent("Monday");
  });

  it("labels each day with its full date, today and the selected day said so", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <Single initial="2026-12-08" />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    expect(day("2026-12-11")).toHaveAttribute("aria-label", "Friday, December 11, 2026, today");
    expect(day("2026-12-11")).toHaveAttribute("data-today");
    expect(day("2026-12-08")).toHaveAttribute("aria-label", "Tuesday, December 8, 2026, selected");
    expect(day("2026-12-08")?.closest("td")).toHaveAttribute("aria-selected", "true");
    expect(day("2026-12-09")?.closest("td")).toHaveAttribute("aria-selected", "false");
  });

  it("opens with the focus on the selected day (else today), one day in the tab order", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <Single initial="2026-12-08" />
        <DatePicker data-testid="dp2" value={null} onChange={() => {}} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    await waitFor(() => expect(focused()).toBe(day("2026-12-08")));
    expect(calendarOf("dp").querySelectorAll('button[data-date][tabindex="0"]')).toHaveLength(1);
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("dp2"));
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
  });

  it("moves with the keys, picks with Enter and gives the focus back to the trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" weekStartsOn={1} onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    const at = async (keys: string, iso: string) => {
      await user.keyboard(keys);
      await waitFor(() => expect(focused()?.dataset.date).toBe(iso));
    };
    await at("{ArrowRight}", "2026-12-12");
    await at("{ArrowLeft}{ArrowLeft}", "2026-12-10");
    await at("{ArrowDown}", "2026-12-17");
    await at("{ArrowUp}", "2026-12-10");
    await at("{Home}", "2026-12-07");
    await at("{End}", "2026-12-13");
    await at("{PageDown}", "2027-01-13");
    expect(within(calendarOf("dp")).getByRole("heading")).toHaveTextContent("January 2027");
    await at("{Shift>}{PageUp}{/Shift}", "2026-01-13");
    await at("{PageDown}", "2026-02-13");
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("2026-02-13");
    await waitFor(() => expect(screen.queryByTestId("dp-calendar")).toBeNull());
    expect(focused()).toBe(screen.getByTestId("dp"));
  });

  it("Space picks too", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-12"));
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith("2026-12-12");
  });

  it("Esc closes without a change and gives the focus back to the trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowRight}{Escape}");
    await waitFor(() => expect(screen.queryByTestId("dp-calendar")).toBeNull());
    expect(focused()).toBe(screen.getByTestId("dp"));
    expect(onChange).not.toHaveBeenCalled();
    // ArrowDown on the trigger opens it again.
    await user.keyboard("{ArrowDown}");
    expect(screen.getByTestId("dp-calendar")).toBeInTheDocument();
  });

  it("the month buttons step months and years, and are named", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <Single initial="2026-12-11" />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    const panel = calendarOf("dp");
    await user.click(within(panel).getByRole("button", { name: "Go to the next month" }));
    expect(within(panel).getByRole("heading")).toHaveTextContent("January 2027");
    await user.click(within(panel).getByRole("button", { name: "Go to the previous year" }));
    expect(within(panel).getByRole("heading")).toHaveTextContent("January 2026");
    await user.click(within(panel).getByRole("button", { name: "Go to the previous month" }));
    await user.click(within(panel).getByRole("button", { name: "Go to the next year" }));
    expect(within(panel).getByRole("heading")).toHaveTextContent("December 2026");
  });

  it("min / max: days outside cannot be picked, the keys stop at them, the months too", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" min="2026-12-05" max="2026-12-20" onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dp"));
    expect(day("2026-12-04")).toHaveAttribute("aria-disabled", "true");
    await user.click(day("2026-12-04") as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("date-prev-month")).toBeDisabled();
    expect(screen.getByTestId("date-next-month")).toBeDisabled();
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{PageDown}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-20"));
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("2026-12-20");
  });
});

describe("DateRangePicker", () => {
  it("two months; the first click starts, the second completes, the span is shaded", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range onChange={onChange} />
      </Wrap>,
    );
    expect(screen.getByTestId("dr")).toHaveTextContent("Pick a range");
    await user.click(screen.getByTestId("dr"));
    const panel = calendarOf("dr");
    expect(within(panel).getAllByRole("grid")).toHaveLength(2);
    expect(
      within(panel)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["December 2026", "January 2027"]);
    const btn = (iso: string) =>
      panel.querySelector<HTMLElement>(
        `button[data-date="${iso}"]:not([data-outside])`,
      ) as HTMLElement;
    await user.click(btn("2026-12-28"));
    expect(onChange).not.toHaveBeenCalled();
    await user.hover(btn("2027-01-02"));
    expect(btn("2026-12-30")).toHaveAttribute("data-range-middle");
    // The January days at the end of December's grid are not shaded a second time.
    const outside = panel.querySelector('[data-month="2026-12"] button[data-date="2027-01-01"]');
    expect(outside).toHaveAttribute("data-outside");
    expect(outside).not.toHaveAttribute("data-range-middle");
    await user.click(btn("2027-01-02"));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ from: "2026-12-28", to: "2027-01-02" });
    expect(screen.getByTestId("dr")).toHaveTextContent("28/12/2026 – 02/01/2027");
    expect(focused()).toBe(screen.getByTestId("dr"));
  });

  it("the keyboard path: Enter starts and completes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range onChange={onChange} />
      </Wrap>,
    );
    await user.click(screen.getByTestId("dr"));
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{Enter}");
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-18"));
    expect(
      calendarOf("dr").querySelector('button[data-date="2026-12-15"]:not([data-outside])'),
    ).toHaveAttribute("data-range-middle");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith({ from: "2026-12-11", to: "2026-12-18" });
  });

  it("the test helper picks a range across months", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range onChange={onChange} />
      </Wrap>,
    );
    await pickRange(user, "dr", "2026-03-30", "2026-04-02");
    expect(onChange).toHaveBeenCalledWith({ from: "2026-03-30", to: "2026-04-02" });
  });
});

describe("the kit slots", () => {
  it("the default kit has both pickers; a kit without them gets the defaults", () => {
    expect(defaultUiKit.DatePicker).toBe(DatePicker);
    expect(defaultUiKit.DateRangePicker).toBe(DateRangePicker);
    const old: UiKit = { ...stubKit };
    delete old.DatePicker;
    delete old.DateRangePicker;
    const kit = resolveUiKit(old);
    expect(kit.DatePicker).toBe(DatePicker);
    expect(kit.Popover).toBe(stubKit.Popover);
  });

  it("the default picker under a host kit draws with that kit's popover", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <UdcUiProvider kit={stubKit}>
          <Probe />
        </UdcUiProvider>
      </Wrap>,
    );
    expect(screen.getByTestId("dp")).toHaveAttribute("data-kit", "stub");
    await user.click(screen.getByTestId("dp"));
    expect(within(calendarOf("dp")).getByRole("grid")).toBeInTheDocument();
  });

  it("a host's own DatePicker is what the table's date editor draws", () => {
    const Own = vi.fn((p: { value: string | null }) => <span data-testid="own">{p.value}</span>);
    render(
      <Wrap>
        <UdcUiProvider kit={{ ...defaultUiKit, DatePicker: Own }}>
          <CellEditor
            def={{ type: "date" }}
            initial="2026-12-11"
            saving={false}
            error={null}
            onCommit={() => {}}
            onCancel={() => {}}
          />
        </UdcUiProvider>
      </Wrap>,
    );
    expect(screen.getByTestId("own")).toHaveTextContent("2026-12-11");
  });
});

describe("the table's inline date editor", () => {
  it("opens with the calendar out; a pick commits", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Editor onCommit={onCommit} onCancel={() => {}} />);
    expect(document.querySelector('input[type="date"]')).toBeNull();
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-12"));
    await user.keyboard("{Enter}");
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("2026-12-12", "enter");
  });

  it("Esc in the calendar cancels the edit at once", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const onCancel = vi.fn();
    render(<Editor onCommit={onCommit} onCancel={onCancel} />);
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("Tab commits the value and moves on", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Editor onCommit={onCommit} onCancel={() => {}} />);
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{Tab}");
    expect(onCommit).toHaveBeenCalledWith("2026-12-11", "tab");
  });

  it("Enter on the trigger commits; leaving the editor commits as a blur", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { unmount } = render(<Editor onCommit={onCommit} onCancel={() => {}} />);
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowLeft}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-10"));
    // Pick, which commits; an editor re-armed by a failed save would take the next Enter.
    await user.keyboard("{Enter}");
    expect(onCommit).toHaveBeenLastCalledWith("2026-12-10", "enter");
    unmount();

    const onCommit2 = vi.fn();
    render(<Editor onCommit={onCommit2} onCancel={() => {}} />);
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.click(screen.getByTestId("outside"));
    await waitFor(() => expect(onCommit2).toHaveBeenCalledWith("2026-12-11", "blur"));
    expect(onCommit2).toHaveBeenCalledTimes(1);
  });

  it("moving the focus between the trigger and the calendar is not a blur", async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(<Editor onCommit={onCommit} onCancel={() => {}} />);
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.click(screen.getByTestId("date-next-month"));
    await user.click(screen.getByTestId("date-prev-month"));
    await new Promise((r) => setTimeout(r, 10));
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe("P6: the trigger on the field tokens, its icon", () => {
  it("reads --udc-field-* with 0.23.0's values as the fallbacks; the shell the height", () => {
    render(
      <Wrap>
        <Single />
      </Wrap>,
    );
    const trigger = screen.getByTestId("dp");
    const cls = trigger.className;
    expect(cls).toContain("udc:text-[length:var(--udc-field-font-size,13px)]");
    expect(cls).toContain("udc:rounded-[var(--udc-field-radius,calc(var(--radius)*0.75))]");
    expect(cls).toContain(
      "udc:border-[color:var(--udc-field-border,color-mix(in_oklab,var(--color-border-strong)_80%,transparent))]",
    );
    expect(cls).toContain("udc:p-[var(--udc-field-padding,0_0.625rem)]");
    expect(cls).toContain("udc:shadow-[shadow:var(--udc-field-shadow,0_1px_2px_0_#0000000d)]");
    const shell = trigger.closest("[data-date-picker]") as HTMLElement;
    expect(shell.className).toContain("udc:h-[var(--udc-field-height,2rem)]");
    expect(shell.className).toContain("udc:w-60");
  });

  it("a host's className height still wins over the token (the table's editor)", () => {
    render(
      <Wrap>
        <Single className="udc:h-7 udc:w-full" />
      </Wrap>,
    );
    const shell = screen.getByTestId("dp").closest("[data-date-picker]") as HTMLElement;
    expect(shell.className).toContain("udc:h-7");
    expect(shell.className).not.toContain("--udc-field-height");
  });

  it("draws CalendarDays by default, the passed icon, or none for null; on both pickers", () => {
    const { unmount } = render(
      <Wrap>
        <Single />
      </Wrap>,
    );
    expect(screen.getByTestId("dp").querySelector("svg.lucide-calendar-days")).not.toBeNull();
    unmount();
    render(
      <Wrap>
        <Single icon={<svg data-testid="own-icon" />} />
        <DateRangePicker
          data-testid="dr"
          value={null}
          onChange={() => {}}
          icon={<svg data-testid="own-range-icon" />}
        />
        <DatePicker data-testid="bare" value={null} onChange={() => {}} icon={null} />
      </Wrap>,
    );
    const own = screen.getByTestId("own-icon");
    expect(own.closest("[data-part='date-picker-icon']")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("dp").querySelector("svg.lucide-calendar-days")).toBeNull();
    expect(screen.getByTestId("dr")).toContainElement(screen.getByTestId("own-range-icon"));
    expect(screen.getByTestId("bare").querySelector("svg")).toBeNull();
  });
});
