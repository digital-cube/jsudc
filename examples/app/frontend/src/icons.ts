import type { IconRegistry } from "@jsudc/react";
import { Power, PowerOff } from "lucide-react";

/**
 * The icons the example's collections name that @jsudc/react does not bundle
 * (`UdcProvider icons`): the companies' row actions, `lucide:power-off` and
 * `lucide:power`, so the `hover` bar draws them as buttons. A module constant:
 * the provider is given the same object on every render.
 */
export const EXAMPLE_ICONS: IconRegistry = {
  "power-off": PowerOff,
  power: Power,
};
