// The text mode's parse error in words, without the editor (React Native 2/19).
import type { FilterTextError } from "@jsudc/core";
import type { Translate } from "../lib/translate.js";

/**
 * A parse error in the reader's language: the message, and what was found where one was expected.
 * @experimental
 */
export function filterTextMessage(t: Translate, e: FilterTextError): string {
  const msg = t("APP", `FT_${e.code}`, e.params);
  return e.code.startsWith("expected_") && e.params.found !== undefined
    ? `${msg}${t("APP", "FT_FOUND", { found: e.params.found })}`
    : msg;
}
