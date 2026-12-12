import { createContext } from "react";
import type { ResolvedUiKit } from "./types.js";

/**
 * The kit a `UdcUiProvider` set, or `null` without one. Its own module, with no import of the
 * default kit, so a component of that kit (the date picker) can read the host's `Popover`
 * without an import cycle through `default.ts`.
 */
export const UiKitContext = createContext<ResolvedUiKit | null>(null);
