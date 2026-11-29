import { Building2, Circle, type LucideIcon, User, Users } from "lucide-react";
import { LUCIDE_ICONS } from "./lucide.generated.js";
import { type IconRegistry, registeredIcon } from "./registry.js";

/** What an unknown name draws: a row never breaks over its icon. */
export const FALLBACK_ICON: LucideIcon = Circle;

/** The bare names the org tree's rows carry (before `lucide:` existed). */
const BARE: Readonly<Record<string, LucideIcon>> = {
  building: Building2,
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
  if (typeof name !== "string" || name.trim() === "") return null;
  const value = name.trim();
  const own = registeredIcon(icons, value);
  if (own) return own;
  if (value.startsWith("lucide:"))
    return LUCIDE_ICONS[value.slice("lucide:".length)] ?? FALLBACK_ICON;
  return BARE[value] ?? FALLBACK_ICON;
}
