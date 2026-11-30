// Icon names without components (React Native 2/19): how a value a collection carries
// (`lucide:user-x`, a legacy bare `building`) becomes a name, and the lookup of a host's
// registry by name. Each platform maps the name to its own component.

/**
 * The bare name of `name`: `lucide:user-x` and `user-x` are both `user-x`.
 * @experimental
 */
export function bareIconName(name: string): string {
  const value = name.trim();
  return value.startsWith("lucide:") ? value.slice("lucide:".length) : value;
}

/**
 * The bare names the org tree's rows carry (before `lucide:` existed), and the lucide name each
 * draws as.
 * @experimental
 */
export const LEGACY_ICON_NAMES: Readonly<Record<string, string>> = Object.freeze({
  building: "building-2",
  users: "users",
  user: "user",
});

/**
 * What an icon value names, as a lucide name: `lucide:<name>` is `<name>`, a legacy bare name
 * its lucide name, and `null` for no name at all (not a string, or blank). Any other bare name
 * names nothing a platform knows: `undefined`, and it draws the fallback.
 * @experimental
 */
export function iconNameOf(value: unknown): string | null | undefined {
  if (typeof value !== "string" || value.trim() === "") return null;
  const v = value.trim();
  if (v.startsWith("lucide:")) return v.slice("lucide:".length);
  return Object.hasOwn(LEGACY_ICON_NAMES, v) ? LEGACY_ICON_NAMES[v] : undefined;
}

/**
 * The entry of a host's registry for `name`, whatever an entry is on the platform (a component):
 * own names only (`toString` is not an icon), the bare key first, then the `lucide:` one.
 * @experimental
 */
export function registeredByName<I>(
  icons: Readonly<Record<string, I>> | undefined,
  name: string,
): I | undefined {
  if (!icons) return undefined;
  const bare = bareIconName(name);
  if (Object.hasOwn(icons, bare)) return icons[bare];
  const prefixed = `lucide:${bare}`;
  return Object.hasOwn(icons, prefixed) ? icons[prefixed] : undefined;
}
