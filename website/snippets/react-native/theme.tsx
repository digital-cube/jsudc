// A brand written as CSS overrides of the tokens becomes a native theme pair.
import {
  createNativeUdcClient,
  resolveToken,
  themesFromCss,
  UdcProvider,
  type UdcTheme,
  useResolveToken,
  useUdcScheme,
} from "@jsudc/react-native";
import type { ReactNode } from "react";
import { Text } from "react-native";

const client = createNativeUdcClient({ httpUrl: "https://api.example.com" });
declare const tokensCss: string; // @jsudc/react/tokens.css, read as text by the bundler or a script

// #region css
// The shape of the web example's brand.css: :root for light, .dark for dark.
const brandCss = `
  :root { --primary: oklch(0.55 0.17 152); --radius: 0.25rem; --font-sans: "Iowan Old Style", Georgia, serif; }
  .dark { --primary: oklch(0.72 0.15 152); }
`;
const acme = themesFromCss(tokensCss, brandCss);

export function BrandedApp({ children }: { children: ReactNode }) {
  // One theme, or { light, dark } that follows the scheme (system until the user picks one).
  return (
    <UdcProvider client={client} theme={acme} scheme="system">
      {children}
    </UdcProvider>
  );
}
// #endregion css

// #region tokens
// A token reference from a view (color: "var(--chart-7)") or from headless, in the theme's colour.
export function Accent({ label }: { label: string }) {
  const resolve = useResolveToken();
  const { scheme, setScheme } = useUdcScheme();
  return (
    <Text
      style={{ color: resolve("var(--chart-7)") }}
      onPress={() => setScheme(scheme === "dark" ? "light" : "dark")}
    >
      {label}
    </Text>
  );
}
// #endregion tokens

export const primaryOf = (theme: UdcTheme): string => resolveToken("var(--primary)", theme);
