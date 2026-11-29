// The host's icons (`UdcProvider icons`): lucide components a host registers by name, which
// `resolveIcon` and `actionIcon` look up before the built-in ones. So an action's
// `icon: lucide:user-x` draws in the `hover` bar, and a table's icon cell or a tree's node
// icon draws it too, without the library bundling every lucide icon.
import type { LucideIcon } from "lucide-react";
import { createContext, createElement, type ReactNode, useContext, useMemo } from "react";

/**
 * Icon name → component, as `UdcProvider icons={…}` takes it: `{ "user-x": UserX }`. A name
 * is the bare lucide name, the one after `lucide:` in a collection's YAML; a key written
 * with the prefix (`"lucide:user-x"`) means the same name.
 */
export type IconRegistry = Readonly<Record<string, LucideIcon>>;

const EMPTY: IconRegistry = Object.freeze({});

/** The bare name of `name`: `lucide:user-x` and `user-x` are both `user-x`. */
export function bareIconName(name: string): string {
  const value = name.trim();
  return value.startsWith("lucide:") ? value.slice("lucide:".length) : value;
}

/** The registered component for `name` (own names only: `toString` is not an icon). */
export function registeredIcon(
  icons: IconRegistry | undefined,
  name: string,
): LucideIcon | undefined {
  if (!icons) return undefined;
  const bare = bareIconName(name);
  if (Object.hasOwn(icons, bare)) return icons[bare];
  const prefixed = `lucide:${bare}`;
  return Object.hasOwn(icons, prefixed) ? icons[prefixed] : undefined;
}

/** `inner`'s names over `outer`'s, keys made bare; either alone when the other is empty. */
export function mergeIconRegistries(outer: IconRegistry, inner: IconRegistry): IconRegistry {
  const own = Object.keys(inner);
  if (own.length === 0) return outer;
  const merged: Record<string, LucideIcon> = { ...outer };
  for (const key of own) {
    const icon = inner[key];
    if (icon) merged[bareIconName(key)] = icon;
  }
  return Object.freeze(merged);
}

const IconsContext = createContext<IconRegistry>(EMPTY);

export interface UdcIconsProviderProps {
  /** Name → component. Keep it stable (a module constant or a memo). */
  icons: IconRegistry;
  children: ReactNode;
}

/**
 * Sets the icons every view below draws with, over the built-in ones. Nested providers add
 * up: an inner provider's names win over an outer one's. `UdcProvider icons` mounts one.
 */
export function UdcIconsProvider({ icons, children }: UdcIconsProviderProps) {
  const outer = useContext(IconsContext);
  const value = useMemo(() => mergeIconRegistries(outer, icons), [outer, icons]);
  return createElement(IconsContext.Provider, { value }, children);
}

/** The host's icons in effect: the providers' names, merged; empty when there is none. */
export function useIconRegistry(): IconRegistry {
  return useContext(IconsContext);
}
