import { useI18n } from "@jsudc/react/i18n";
import { useContext } from "react";
import { NATIVE_SECTION, NATIVE_TERMS, type NativeTerm } from "./messages.js";
import { I18nPresentContext } from "./present.js";

/**
 * The kit's word for `term` in the locale in effect; English outside a `UdcI18nProvider` (a kit
 * primitive in a test, or a host that mounts no provider).
 */
export function useKitT(): (term: NativeTerm, vars?: Record<string, string | number>) => string {
  const present = useContext(I18nPresentContext);
  // `present` never changes for a mounted component (the provider sits above it), so the hook
  // order is stable.
  if (!present)
    return (term, vars) =>
      NATIVE_TERMS[term].en.replace(/\{(\w+)\}/g, (m, k: string) => String(vars?.[k] ?? m));
  // biome-ignore lint/correctness/useHookAtTopLevel: see above.
  const { t } = useI18n();
  return (term, vars) => t(NATIVE_SECTION, term, vars);
}
