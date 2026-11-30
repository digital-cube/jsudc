import { Building2, Circle, type LucideIcon, User, Users } from "lucide-react";
import { LUCIDE_ICONS } from "./lucide.generated.js";
import { iconNameOf } from "./names.js";
import { type IconRegistry, registeredIcon } from "./registry.js";

/** What an unknown name draws: a row never breaks over its icon. */
export const FALLBACK_ICON: LucideIcon = Circle;

/** The legacy bare names' icons, by the lucide name `iconNameOf` gives them. */
const LEGACY: Readonly<Record<string, LucideIcon>> = {
  "building-2": Building2,
  users: Users,
  user: User,
};

/**
 * The icon a row names: the host's registered icon of that name (`icons`, from
 * `useIconRegistry()`: `UdcProvider icons`), else `lucide:<kebab-name>` from the
 * bundled map (`LUCIDE_ICONS`), a bare legacy name, else the fallback. `null` for
 * no name at all.
 */
export function resolveIcon(name: unknown, icons?: IconRegistry): LucideIcon | null {
  const named = iconNameOf(name);
  if (named === null || typeof name !== "string") return null;
  const own = registeredIcon(icons, name.trim());
  if (own) return own;
  if (named === undefined) return FALLBACK_ICON;
  // A `lucide:` name draws from the bundled map; a legacy bare name from its own few.
  return (name.trim().startsWith("lucide:") ? LUCIDE_ICONS[named] : LEGACY[named]) ?? FALLBACK_ICON;
}
