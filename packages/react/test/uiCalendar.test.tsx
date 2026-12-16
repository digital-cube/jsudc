// L10: the kit's `Calendar`, the month grid inline — single and range picking (controlled to the
// half-picked step), one and two months, the week's first day, min / max and more disabled days,
// the footer, a controlled month, the keyboard and the focus, the kit slot.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Calendar, type DateRange, type UiCalendarProps, type UiKit } from "../src";
import { UdcI18nProvider } from "../src/i18n/i18n";
import { UdcClockProvider } from "../src/time/clock";
import { TimezoneProvider } from "../src/time/timezone";
import { resolveUiKit } from "../src/ui-kit/context";
import { defaultUiKit } from "../src/ui-kit/default";
import { Calendar as UiCalendar } from "../src/ui-kit/ui";
import { stubKit } from "./stubKit";

// Today is Friday 11 December 2026 at noon in Belgrade.
const NOW = Date.UTC(2026, 11, 11, 11);

function Wrap({ children }: { children: ReactNode }) {
  return (
    <UdcI18nProvider locale="en" htmlLang={false}>
      <TimezoneProvider zone="Europe/Belgrade">
        <UdcClockProvider now={() => NOW}>{children}</UdcClockProvider>
      </TimezoneProvider>
    </UdcI18nProvider>
  );
}

type Rest = Partial<Omit<UiCalendarProps, "mode" | "value" | "onChange">>;

function Single({
  initial = null,
  onChange,
  ...rest
}: Rest & { initial?: string | null; onChange?: (v: string | null) => void }) {
  const [v, setV] = useState<string | null>(initial);
  return (
    <Calendar
      data-testid="cal"
      {...rest}
      mode="single"
      value={v}
      onChange={(x) => {
        setV(x);
        onChange?.(x);
      }}
    />
  );
}

function Range({
  initial = null,
  onChange,
  clear,
  ...rest
}: Rest & {
  initial?: DateRange | null;
  onChange?: (v: DateRange | null) => void;
  clear?: boolean;
}) {
  const [v, setV] = useState<DateRange | null>(initial);
  const set = (x: DateRange | null) => {
    setV(x);
    onChange?.(x);
  };
  return (
    <Calendar
      data-testid="cal"
      {...rest}
      mode="range"
      value={v}
      onChange={set}
      footer={
        clear ? (
          <button type="button" data-testid="clear" onClick={() => set(null)}>
            Clear
          </button>
        ) : undefined
      }
    />
  );
}

const cal = () => screen.getByTestId("cal");
const day = (iso: string) => cal().querySelector<HTMLButtonElement>(`button[data-date="${iso}"]`);
/** A day of a given month (two months share the days around them). */
const dayIn = (month: string, iso: string) =>
  cal().querySelector<HTMLButtonElement>(`[data-month="${month}"] button[data-date="${iso}"]`);
const months = () =>
  [...cal().querySelectorAll<HTMLElement>("[data-month]")].map((m) => m.dataset.month);
const focused = () => document.activeElement as HTMLElement | null;

describe("Calendar: inline", () => {
  it("draws the grid with its navigation, no trigger and no popover", () => {
    render(
      <Wrap>
        <Single />
      </Wrap>,
    );
    expect(cal()).toHaveAttribute("data-calendar", "single");
    expect(months()).toEqual(["2026-12"]);
    expect(within(cal()).getByRole("grid")).toBeInTheDocument();
    expect(within(cal()).getByRole("heading")).toHaveTextContent("December 2026");
    expect(within(cal()).getByTestId("date-prev-month")).toHaveAccessibleName(
      "Go to the previous month",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector("[aria-haspopup]")).toBeNull();
    // Without `autoFocus` it leaves the focus where it was.
    expect(focused()).toBe(document.body);
  });

  it("rings today from the host's clock, one day in the tab order", () => {
    render(
      <Wrap>
        <Single />
      </Wrap>,
    );
    expect(day("2026-12-11")).toHaveAttribute("data-today");
    expect(day("2026-12-11")).toHaveAttribute("aria-label", "Friday, December 11, 2026, today");
    expect(cal().querySelectorAll('button[data-date][tabindex="0"]')).toHaveLength(1);
    expect(day("2026-12-11")).toHaveAttribute("tabindex", "0");
  });

  it("works without any provider (English, the default kit, the real clock)", () => {
    render(<Calendar mode="single" value="2026-12-08" onChange={() => {}} data-testid="cal" />);
    expect(within(cal()).getByRole("heading")).toHaveTextContent("December 2026");
    expect(day("2026-12-08")?.closest("td")).toHaveAttribute("aria-selected", "true");
  });

  it("is named as a group only when the host names it", () => {
    render(
      <Wrap>
        <Calendar mode="single" value={null} onChange={() => {}} aria-label="Warranty until" />
      </Wrap>,
    );
    expect(screen.getByRole("group", { name: "Warranty until" })).toHaveAttribute(
      "data-calendar",
      "single",
    );
  });
});

describe("Calendar: single", () => {
  it("a click picks the day; the value is marked selected", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-08" onChange={onChange} />
      </Wrap>,
    );
    expect(day("2026-12-08")).toHaveAttribute("aria-label", "Tuesday, December 8, 2026, selected");
    expect(day("2026-12-08")).toHaveAttribute("data-selected");
    await user.click(day("2026-12-15") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith("2026-12-15");
    expect(day("2026-12-15")?.closest("td")).toHaveAttribute("aria-selected", "true");
    expect(day("2026-12-08")?.closest("td")).toHaveAttribute("aria-selected", "false");
    // Still there: an inline calendar does not close.
    expect(cal()).toBeInTheDocument();
  });

  it("opens on the value's month, else today's", () => {
    render(
      <Wrap>
        <Single initial="2027-03-05" />
      </Wrap>,
    );
    expect(months()).toEqual(["2027-03"]);
  });
});

describe("Calendar: range", () => {
  it("the first click starts (to: null), the second ends, the span is shaded", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range onChange={onChange} />
      </Wrap>,
    );
    expect(cal()).toHaveAttribute("data-calendar", "range");
    await user.click(day("2026-12-08") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-08", to: null });
    expect(day("2026-12-08")).toHaveAttribute("data-range-start");
    // The pointer previews the end.
    await user.hover(day("2026-12-10") as HTMLElement);
    expect(day("2026-12-09")).toHaveAttribute("data-range-middle");
    expect(day("2026-12-10")).toHaveAttribute("data-range-end");
    await user.click(day("2026-12-12") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-08", to: "2026-12-12" });
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(day("2026-12-08")).toHaveAttribute("data-range-start");
    expect(day("2026-12-10")).toHaveAttribute("data-range-middle");
    expect(day("2026-12-12")).toHaveAttribute("data-range-end");
    expect(day("2026-12-10")?.closest("td")).toHaveAttribute("aria-selected", "true");
    expect(day("2026-12-13")?.closest("td")).toHaveAttribute("aria-selected", "false");
  });

  it("a click before the start restarts there; a click after a whole range starts anew", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range onChange={onChange} />
      </Wrap>,
    );
    await user.click(day("2026-12-10") as HTMLElement);
    await user.click(day("2026-12-04") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-04", to: null });
    await user.click(day("2026-12-06") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-04", to: "2026-12-06" });
    await user.click(day("2026-12-20") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-20", to: null });
    expect(day("2026-12-04")).not.toHaveAttribute("data-range-start");
  });

  it("a range in progress from the host is drawn as one (to empty)", () => {
    render(
      <Wrap>
        <Range initial={{ from: "2026-12-03", to: null }} />
      </Wrap>,
    );
    expect(day("2026-12-03")).toHaveAttribute("data-range-start");
    expect(months()).toEqual(["2026-12"]);
  });

  it("two months side by side; a range across them shades each month's own days", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range months={2} onChange={onChange} />
      </Wrap>,
    );
    expect(cal()).toHaveAttribute("data-months", "2");
    expect(months()).toEqual(["2026-12", "2027-01"]);
    expect(within(cal()).getAllByRole("grid")).toHaveLength(2);
    // One set of month buttons: back before the first month, forward after the second.
    expect(within(cal()).getAllByTestId("date-next-month")).toHaveLength(1);
    await user.click(dayIn("2026-12", "2026-12-28") as HTMLElement);
    await user.click(dayIn("2027-01", "2027-01-03") as HTMLElement);
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-28", to: "2027-01-03" });
    expect(dayIn("2027-01", "2027-01-01")).toHaveAttribute("data-range-middle");
    // The 1 January drawn as an outside day of December is not shaded twice.
    expect(dayIn("2026-12", "2027-01-01")).not.toHaveAttribute("data-range-middle");
  });

  it("the footer sits under the grid; a Clear there empties the range", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range initial={{ from: "2026-12-08", to: "2026-12-12" }} clear onChange={onChange} />
      </Wrap>,
    );
    const footer = cal().querySelector("[data-calendar-footer]") as HTMLElement;
    expect(footer).toContainElement(screen.getByTestId("clear"));
    // After the months in the document order.
    const grid = within(cal()).getByRole("grid");
    expect(grid.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(day("2026-12-10")).toHaveAttribute("data-range-middle");
    await user.click(screen.getByTestId("clear"));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(cal().querySelector("[data-range-start],[data-range-middle]")).toBeNull();
  });

  it("no footer, no footer row", () => {
    render(
      <Wrap>
        <Range />
      </Wrap>,
    );
    expect(cal().querySelector("[data-calendar-footer]")).toBeNull();
  });
});

describe("Calendar: the week, the bounds", () => {
  it("the week starts on the locale's day: Sunday in en-US", () => {
    render(
      <Wrap>
        <Single />
      </Wrap>,
    );
    expect(within(cal()).getAllByRole("columnheader")[0]).toHaveTextContent("Sunday");
  });

  it("weekStartsOn: 1", () => {
    render(
      <Wrap>
        <Single weekStartsOn={1} />
      </Wrap>,
    );
    const headers = within(cal()).getAllByRole("columnheader");
    expect(headers[0]).toHaveTextContent("Monday");
    expect(headers[6]).toHaveTextContent("Sunday");
    // December 2026 starts on a Tuesday: the grid's first day is Monday 30 November.
    expect(cal().querySelector("tbody button")).toHaveAttribute("data-date", "2026-11-30");
  });

  it("min / max: days outside cannot be picked and the month buttons stop at them", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range min="2026-12-05" max="2026-12-20" onChange={onChange} />
      </Wrap>,
    );
    expect(day("2026-12-04")).toHaveAttribute("aria-disabled", "true");
    expect(day("2026-12-21")).toHaveAttribute("aria-disabled", "true");
    expect(day("2026-12-05")).not.toHaveAttribute("aria-disabled");
    await user.click(day("2026-12-04") as HTMLElement);
    await user.click(day("2026-12-21") as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
    expect(within(cal()).getByTestId("date-prev-month")).toBeDisabled();
    expect(within(cal()).getByTestId("date-next-month")).toBeDisabled();
  });

  it("isDayDisabled: more days drawn disabled and not picked", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single isDayDisabled={(d) => d === "2026-12-25"} onChange={onChange} />
      </Wrap>,
    );
    expect(day("2026-12-25")).toHaveAttribute("aria-disabled", "true");
    await user.click(day("2026-12-25") as HTMLElement);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Calendar: the month", () => {
  it("uncontrolled: the month buttons step it and keep the focus", async () => {
    const user = userEvent.setup();
    const onMonthChange = vi.fn();
    render(
      <Wrap>
        <Single onMonthChange={onMonthChange} />
      </Wrap>,
    );
    const next = within(cal()).getByTestId("date-next-month");
    await user.click(next);
    expect(months()).toEqual(["2027-01"]);
    expect(onMonthChange).toHaveBeenLastCalledWith("2027-01");
    expect(focused()).toBe(next);
    // The tab stop follows onto the shown month.
    expect(day("2027-01-11")).toHaveAttribute("tabindex", "0");
    await user.click(within(cal()).getByTestId("date-prev-year"));
    expect(months()).toEqual(["2026-01"]);
  });

  it("controlled: shows `month`, asks for another, and waits for the host", async () => {
    const user = userEvent.setup();
    const onMonthChange = vi.fn();
    const { rerender } = render(
      <Wrap>
        <Single month="2027-03" onMonthChange={onMonthChange} />
      </Wrap>,
    );
    expect(months()).toEqual(["2027-03"]);
    // The tab stop is on the shown month, not on today's.
    expect(cal().querySelectorAll('[data-month="2027-03"] button[tabindex="0"]')).toHaveLength(1);
    await user.click(within(cal()).getByTestId("date-next-month"));
    expect(onMonthChange).toHaveBeenLastCalledWith("2027-04");
    expect(months()).toEqual(["2027-03"]);
    rerender(
      <Wrap>
        <Single month="2027-04" onMonthChange={onMonthChange} />
      </Wrap>,
    );
    expect(months()).toEqual(["2027-04"]);
  });
});

describe("Calendar: the keyboard", () => {
  it("autoFocus puts the focus on the value; the keys move it, the month steps with it", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Single initial="2026-12-11" weekStartsOn={1} autoFocus onChange={onChange} />
      </Wrap>,
    );
    await waitFor(() => expect(focused()).toBe(day("2026-12-11")));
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
    expect(within(cal()).getByRole("heading")).toHaveTextContent("January 2027");
    await at("{Shift>}{PageUp}{/Shift}", "2026-01-13");
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith("2026-01-13");
    // Still on the picked day: nothing closed.
    expect(focused()?.dataset.date).toBe("2026-01-13");
    await at("{ArrowRight}", "2026-01-14");
    await user.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith("2026-01-14");
  });

  it("range by keys: Enter starts, the focus previews, Enter ends", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Wrap>
        <Range autoFocus onChange={onChange} />
      </Wrap>,
    );
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-11", to: null });
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await waitFor(() => expect(day("2026-12-13")).toHaveAttribute("data-range-end"));
    expect(day("2026-12-12")).toHaveAttribute("data-range-middle");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ from: "2026-12-11", to: "2026-12-13" });
  });

  it("the keys stop at min / max", async () => {
    const user = userEvent.setup();
    render(
      <Wrap>
        <Single initial="2026-12-11" min="2026-12-09" autoFocus />
      </Wrap>,
    );
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-09"));
  });

  it("the keys a grid handles do not reach an editor around it; Esc does", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(
      <Wrap>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a key listener standing in for an editor. */}
        <div onKeyDown={(e) => outer(e.key)}>
          <Single initial="2026-12-11" autoFocus />
        </div>
      </Wrap>,
    );
    await waitFor(() => expect(focused()?.dataset.date).toBe("2026-12-11"));
    await user.keyboard("{ArrowRight}{Enter}{Escape}");
    expect(outer.mock.calls.map((c) => c[0])).toEqual(["Escape"]);
  });
});

/** A host's own calendar, for the kit slot. */
const Own = () => null;

describe("Calendar: the kit slot", () => {
  it("in the default kit and in @jsudc/react/ui; a kit without it gets the default", () => {
    expect(defaultUiKit.Calendar).toBe(Calendar);
    expect(UiCalendar).toBe(Calendar);
    const old: UiKit = { ...stubKit };
    delete old.Calendar;
    expect(resolveUiKit(old).Calendar).toBe(Calendar);
    expect(resolveUiKit({ ...stubKit, Calendar: Own }).Calendar).toBe(Own);
  });
});
