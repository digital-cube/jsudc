import { isBusy } from "@jsudc/core";

/** The words of a `busy` refusal: a warning that the same write may be tried again. */
export interface BusyMessage {
  variant: "warning";
  title: string;
  description: string;
}

/**
 * What to tell the reader about a write the server refused with `busy` (@jsudc/core 0.7.0):
 * another writer held the data's lock longer than the server waits. `null` for any other error.
 * The web's `busyToast` shows it as a toast; a native host as its own.
 * @experimental
 */
export function busyMessage(
  err: unknown,
  t: (section: string, term: string) => string,
): BusyMessage | null {
  if (!isBusy(err)) return null;
  return { variant: "warning", title: t("APP", "BUSY_TITLE"), description: t("APP", "BUSY_BODY") };
}
