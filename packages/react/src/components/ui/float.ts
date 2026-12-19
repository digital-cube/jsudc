/*
 * N8: what every floating panel of the default kit shares (the dropdown menu and its sub menus,
 * the popover, the hover card, the select's list, the lookup combobox's list). tokens.css,
 * "Floating panel tokens", documents the five tokens; no sheet of the library declares them,
 * the scoped one included, so a value a host puts on `:root` / `.dark` reaches the portalled
 * panel through inheritance. Every class is written out whole: Tailwind finds them by reading
 * this file.
 */

/**
 * The class on a panel's content element. tokens.css re-points `--border`, `--hover` and
 * `--selected` for everything inside it to `--udc-float-border` / `-hover` / `-selected` (each
 * falling back to the page's own), so every separator, inner line, highlighted item and picked
 * fill inside follows the panel, a host's content and a `Command` in a `Popover` included. A
 * host's own floating element can carry it to get the same.
 */
export const FLOAT_CLASS = "udc-float";

/** The panel's own edge: `--udc-float-border`, else the page's `--border`. */
export const FLOAT_EDGE = "udc:border-[color:var(--udc-float-border,var(--border))]";

/**
 * The dropdown menu's shadow, its sub menus' and the row / card menus': `--udc-menu-shadow`,
 * else 0.21.0's `shadow-lg` in black at 5%, 40% in dark.
 */
export const MENU_SHADOW =
  "udc:[box-shadow:var(--udc-menu-shadow,0_10px_15px_-3px_oklab(0_0_0/0.05),0_4px_6px_-4px_oklab(0_0_0/0.05))] udc:dark:[box-shadow:var(--udc-menu-shadow,0_10px_15px_-3px_oklab(0_0_0/0.4),0_4px_6px_-4px_oklab(0_0_0/0.4))]";

/**
 * The popover's shadow, the hover card's and the select's (a `Command` in a popover has the
 * popover's): `--udc-popover-shadow`, else 0.21.0's, the same as the menu's.
 */
export const POPOVER_SHADOW =
  "udc:[box-shadow:var(--udc-popover-shadow,0_10px_15px_-3px_oklab(0_0_0/0.05),0_4px_6px_-4px_oklab(0_0_0/0.05))] udc:dark:[box-shadow:var(--udc-popover-shadow,0_10px_15px_-3px_oklab(0_0_0/0.4),0_4px_6px_-4px_oklab(0_0_0/0.4))]";

/** The lookup combobox's list: `--udc-popover-shadow`, else 0.21.0's `shadow-md` (both themes). */
export const LIST_SHADOW =
  "udc:[box-shadow:var(--udc-popover-shadow,0_4px_6px_-1px_#0000001a,0_2px_4px_-2px_#0000001a)]";
