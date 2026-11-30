// The host's icons (`UdcProvider icons`) and the resolution of an icon value to a component:
// ticket 2's names (`iconNameOf`, `registeredByName`) with lucide-react-native components.
import { bareIconName, iconNameOf, registeredByName } from "@jsudc/react/headless";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { NativeIcon } from "../kit/types.js";
import { FALLBACK_ICON, LEGACY_ICONS, LUCIDE_ICONS } from "./lucide.js";

/**
 * Icon name → component, as `UdcProvider icons={…}` takes it: `{ "user-x": UserXIcon }` from
 * lucide-react-native. A key written with the prefix (`"lucide:user-x"`) means the same name.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export type NativeIconRegistry = Readonly<Record<string, NativeIcon>>;

const EMPTY: NativeIconRegistry = Object.freeze({});
const IconsContext = createContext<NativeIconRegistry>(EMPTY);

/** `inner`'s names over `outer`'s, keys made bare. */
export function mergeNativeIconRegistries(
  outer: NativeIconRegistry,
  inner: NativeIconRegistry,
): NativeIconRegistry {
  const own = Object.keys(inner);
  if (own.length === 0) return outer;
  const merged: Record<string, NativeIcon> = { ...outer };
  for (const key of own) {
    const icon = inner[key];
    if (icon) merged[bareIconName(key)] = icon;
  }
  return Object.freeze(merged);
}

/** Sets the icons below, over the outer provider's. `UdcProvider icons` mounts one. */
export function UdcIconsProvider({
  icons,
  children,
}: {
  icons: NativeIconRegistry;
  children?: ReactNode;
}) {
  const outer = useContext(IconsContext);
  const value = useMemo(() => mergeNativeIconRegistries(outer, icons), [outer, icons]);
  return <IconsContext.Provider value={value}>{children}</IconsContext.Provider>;
}

/** The host's icons in effect. */
export function useIconRegistry(): NativeIconRegistry {
  return useContext(IconsContext);
}

/**
 * The icon a value names: the host's registered icon of that name, else `lucide:<name>` from
 * the bundled map, a legacy bare name, else the fallback circle. `null` for no name at all.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function resolveIcon(name: unknown, icons?: NativeIconRegistry): NativeIcon | null {
  const named = iconNameOf(name);
  if (named === null || typeof name !== "string") return null;
  const own = registeredByName(icons, name.trim());
  if (own) return own;
  if (named === undefined) return FALLBACK_ICON;
  const map = name.trim().startsWith("lucide:") ? LUCIDE_ICONS : LEGACY_ICONS;
  return (Object.hasOwn(map, named) ? map[named] : undefined) ?? FALLBACK_ICON;
}

/** `resolveIcon` with the icons in effect. */
export function useResolveIcon(): (name: unknown) => NativeIcon | null {
  const icons = useIconRegistry();
  return (name) => resolveIcon(name, icons);
}

/** The icon `name` names, drawn; nothing for no name. */
export function UdcIcon({
  name,
  size = 18,
  color,
}: {
  name: unknown;
  size?: number;
  color?: string;
}) {
  const Icon = useResolveIcon()(name);
  if (!Icon) return null;
  return <Icon size={size} {...(color === undefined ? {} : { color })} />;
}
