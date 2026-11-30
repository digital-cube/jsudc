import type { NativeIconRegistry } from "@jsudc/react-native";
import { Power, PowerOff } from "lucide-react-native";

/**
 * The example's own icons, by the names its views use (`row_action_defs` of companies), as on
 * the web (`frontend/src/icons.ts`); every `lucide:<name>` is the package's already.
 */
export const EXAMPLE_ICONS: NativeIconRegistry = {
  "power-off": PowerOff,
  power: Power,
};
