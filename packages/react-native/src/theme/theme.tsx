// The theme in effect, the light / dark / system choice, and token references → colours
// (spec 2026-11-30 §7.3).
import { getUdcStorage } from "@jsudc/react/headless";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import type { UdcTheme } from "./css.js";
import { resolveToken } from "./resolve.js";
import { darkTheme, lightTheme } from "./themes.generated.js";

export { resolveToken };

/** Where the scheme choice is kept: the web's key (`ThemeProvider` of `@jsudc/react`). */
export const THEME_STORAGE_KEY = "udc-theme";

/** `system` follows the device; the web's `ThemeProvider` has only light and dark. */
export type UdcScheme = "light" | "dark" | "system";

/** One theme for both schemes, or a pair. */
export type UdcThemeProp = UdcTheme | { light: UdcTheme; dark: UdcTheme };

export interface UdcThemeContextValue {
  theme: UdcTheme;
  /** The choice, as stored. */
  scheme: UdcScheme;
  /** Store a new choice (under `udc-theme`) and apply it. */
  setScheme: (scheme: UdcScheme) => void;
}

const ThemeContext = createContext<UdcThemeContextValue | null>(null);

function isScheme(v: unknown): v is UdcScheme {
  return v === "light" || v === "dark" || v === "system";
}

function pairOf(theme: UdcThemeProp | undefined): { light: UdcTheme; dark: UdcTheme } {
  if (!theme) return { light: lightTheme, dark: darkTheme };
  return "colors" in theme ? { light: theme, dark: theme } : theme;
}

export interface UdcThemeProviderProps {
  /** Default: the package's pair, generated from `@jsudc/react/tokens.css`. */
  theme?: UdcThemeProp;
  /**
   * The scheme when the user has not chosen one (nothing stored under `udc-theme`). Default
   * `system`.
   */
  scheme?: UdcScheme;
  children: ReactNode;
}

/**
 * The theme for everything under it. The scheme is the stored choice, else `scheme`; `system`
 * follows `useColorScheme()`. Read the storage after it is hydrated (`UdcProvider` mounts this
 * below its storage gate).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function UdcThemeProvider({
  theme,
  scheme: initial = "system",
  children,
}: UdcThemeProviderProps) {
  const [scheme, setOwn] = useState<UdcScheme>(() => {
    const stored = getUdcStorage().get(THEME_STORAGE_KEY);
    return isScheme(stored) ? stored : initial;
  });
  const system = useColorScheme();
  const pair = pairOf(theme);
  const dark = scheme === "system" ? system === "dark" : scheme === "dark";
  const active = dark ? pair.dark : pair.light;
  const setScheme = useCallback((next: UdcScheme) => {
    try {
      getUdcStorage().set(THEME_STORAGE_KEY, next);
    } catch {
      // Not persisted; the choice still applies.
    }
    setOwn(next);
  }, []);
  const value = useMemo(() => ({ theme: active, scheme, setScheme }), [active, scheme, setScheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** The theme in effect: the provider's, else the package's light theme. */
export function useUdcTheme(): UdcTheme {
  return useContext(ThemeContext)?.theme ?? lightTheme;
}

/** The scheme choice and its setter; outside a provider a fixed `light` that ignores `set`. */
export function useUdcScheme(): Omit<UdcThemeContextValue, "theme"> {
  const ctx = useContext(ThemeContext);
  return ctx ?? { scheme: "light", setScheme: () => {} };
}

/** `resolveToken` bound to the theme in effect. */
export function useResolveToken(): (value: string) => string {
  const theme = useUdcTheme();
  return useCallback((value: string) => resolveToken(value, theme), [theme]);
}

/** The font family to draw with: the theme's, else the platform's (`undefined`: the system UI font). */
export function fontFamilyOf(theme: UdcTheme, kind: "sans" | "mono"): string | undefined {
  if (kind === "sans") return theme.fontSans ?? undefined;
  return theme.fontMono ?? Platform.select({ ios: "Menlo", default: "monospace" });
}
