import { type ReactNode, useContext, useMemo } from "react";
import { Calendar } from "../components/ui/calendar.js";
import { DatePicker, DateRangePicker } from "../components/ui/date-picker.js";
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "../components/ui/dropdown-menu.js";
import { defaultUiKit } from "./default.js";
import { UiKitContext } from "./kitContext.js";
import type { ResolvedUiKit, UiKit } from "./types.js";

export interface UdcUiProviderProps {
  /** The primitives every renderer below draws with. Keep it stable (a module constant). */
  kit: UiKit;
  children: ReactNode;
}

/**
 * The kit with its optional slots filled: a kit written before the date pickers (0.16.0) or the
 * calendar (L10) gets the default ones, drawn with its own `Popover` and `Button`; one written
 * before the submenu and radio items (M1, 0.21.0) gets the default (Radix) ones.
 */
export function resolveUiKit(kit: UiKit): ResolvedUiKit {
  return {
    ...kit,
    DatePicker: kit.DatePicker ?? DatePicker,
    DateRangePicker: kit.DateRangePicker ?? DateRangePicker,
    Calendar: kit.Calendar ?? Calendar,
    DropdownMenuSub: kit.DropdownMenuSub ?? DropdownMenuSub,
    DropdownMenuSubTrigger: kit.DropdownMenuSubTrigger ?? DropdownMenuSubTrigger,
    DropdownMenuSubContent: kit.DropdownMenuSubContent ?? DropdownMenuSubContent,
    DropdownMenuRadioGroup: kit.DropdownMenuRadioGroup ?? DropdownMenuRadioGroup,
    DropdownMenuRadioItem: kit.DropdownMenuRadioItem ?? DropdownMenuRadioItem,
  };
}

/** Sets the UI kit for everything below it. */
export function UdcUiProvider({ kit, children }: UdcUiProviderProps) {
  const value = useMemo(() => resolveUiKit(kit), [kit]);
  return <UiKitContext.Provider value={value}>{children}</UiKitContext.Provider>;
}

/**
 * The kit in effect: the nearest `UdcUiProvider`'s, else `defaultUiKit`. Without a provider the
 * renderers draw with the default kit, so a renderer mounted on its own (a test, a host page
 * without `UdcProvider`) still works.
 */
export function useUiKit(): ResolvedUiKit {
  return useContext(UiKitContext) ?? defaultUiKit;
}
