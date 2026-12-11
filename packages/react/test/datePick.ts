// Picking a day in the kit's date picker from a test: open it, step the months to the day's,
// click the day. The calendar opens on the value or on today, so the steps depend on neither.
import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

const monthKey = (iso: string) => iso.slice(0, 7);

/** The open calendar of the picker whose trigger has `testId`. */
export function calendarOf(testId: string): HTMLElement {
  return screen.getByTestId(`${testId}-calendar`);
}

/** Step the open calendar until `iso`'s month is the first one shown, then click the day. */
export async function clickDay(user: UserEvent, testId: string, iso: string): Promise<void> {
  for (let i = 0; i < 600; i++) {
    const panel = calendarOf(testId);
    const months = [...panel.querySelectorAll<HTMLElement>("[data-month]")].map(
      (m) => m.dataset.month ?? "",
    );
    const first = months[0] ?? "";
    if (months.includes(monthKey(iso))) {
      const day = panel.querySelector<HTMLElement>(
        `[data-month="${monthKey(iso)}"] button[data-date="${iso}"]`,
      );
      if (!day) throw new Error(`no day ${iso}`);
      await user.click(day);
      return;
    }
    const step = monthKey(iso) < first ? "date-prev-month" : "date-next-month";
    await user.click(within(panel).getByTestId(step));
  }
  throw new Error(`could not reach ${iso}`);
}

/** Open the picker with `testId` and pick `iso`. */
export async function pickDate(user: UserEvent, testId: string, iso: string): Promise<void> {
  await user.click(screen.getByTestId(testId));
  await clickDay(user, testId, iso);
}

/** Open the range picker with `testId` and pick `from`, then `to`. */
export async function pickRange(
  user: UserEvent,
  testId: string,
  from: string,
  to: string,
): Promise<void> {
  await user.click(screen.getByTestId(testId));
  await clickDay(user, testId, from);
  await clickDay(user, testId, to);
}
