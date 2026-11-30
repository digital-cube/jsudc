import { useI18n } from "@jsudc/react/i18n";
import { useContext } from "react";
import { I18nPresentContext } from "./present.js";

/** The `Intl` tag of the locale in effect; `undefined` (the device's) outside a provider. */
export function useIntlLocale(): string | undefined {
  const present = useContext(I18nPresentContext);
  if (!present) return undefined;
  // biome-ignore lint/correctness/useHookAtTopLevel: `present` is fixed for a mounted component.
  return useI18n().intlLocale;
}
