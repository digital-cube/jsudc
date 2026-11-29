import { storage } from "@jsudc/react";

export const BRANDS = ["default", "acme"] as const;
export type Brand = (typeof BRANDS)[number];

const isBrand = (v: unknown): v is Brand => BRANDS.includes(v as Brand);

/** The stored brand; `default` before the first choice. */
export function loadBrand(): Brand {
  const v = storage.get("example:brand");
  return isBrand(v) ? v : "default";
}

// #region apply
/** Puts `brand` on <html> (only the attribute, nothing stored). */
export function applyBrand(brand: Brand): void {
  const root = document.documentElement;
  if (brand === "default") root.removeAttribute("data-brand");
  else root.setAttribute("data-brand", brand);
}
// #endregion apply
