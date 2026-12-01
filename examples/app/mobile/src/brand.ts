import { getUdcStorage } from "@jsudc/react/headless";
import type { UdcTheme, UdcThemeProp } from "@jsudc/react-native";
import { useCallback, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { acmeDarkTheme, acmeLightTheme } from "./brand.generated";

/*
 * The brand (spec 2026-11-30 §9.2, §7.3): Default is the package's own pair of themes, Acme the
 * pair generated from the web example's `frontend/src/brand.css` by the package's script
 * (`npm run brand`, src/brand.generated.ts, held current by test/brand.test.ts). The web puts
 * `data-brand="acme"` on <html>; here the choice is `UdcProvider theme`. Kept in the library's
 * storage seam under a `udc` key (only those are hydrated), so it survives a restart.
 */

export const BRANDS = ["default", "acme"] as const;
export type Brand = (typeof BRANDS)[number];

export const BRAND_KEY = "udc-example:brand";
export const BRAND_PARAM = "brand";

export const isBrand = (v: unknown): v is Brand => BRANDS.includes(v as Brand);

/**
 * The font of a generated theme on this platform. brand.css names "Iowan Old Style" first, a
 * font iOS ships and Android does not; Android draws an unknown family in its sans, so there the
 * generic `serif` stands for the stack's own fallback (Georgia, serif).
 */
export function platformFont(theme: UdcTheme, os: string = Platform.OS): UdcTheme {
  if (os === "ios" || theme.fontSans === null) return theme;
  return { ...theme, fontSans: "serif" };
}

const ACME: UdcThemeProp = {
  light: platformFont(acmeLightTheme),
  dark: platformFont(acmeDarkTheme),
};

/** `UdcProvider theme` for a brand: none for Default (the package's pair). */
export function themeOf(brand: Brand): UdcThemeProp | undefined {
  return brand === "acme" ? ACME : undefined;
}

let current: Brand = "default";
const listeners = new Set<() => void>();

/** Reads the stored brand; call once the storage is hydrated. */
export function initBrand(): void {
  const v = getUdcStorage().get(BRAND_KEY);
  current = isBrand(v) ? v : "default";
}

export function getBrand(): Brand {
  return current;
}

export function setBrand(brand: Brand): void {
  if (brand === current) return;
  current = brand;
  getUdcStorage().set(BRAND_KEY, brand);
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBrand(): [Brand, (brand: Brand) => void] {
  const brand = useSyncExternalStore(subscribe, getBrand);
  return [brand, useCallback(setBrand, [])];
}
