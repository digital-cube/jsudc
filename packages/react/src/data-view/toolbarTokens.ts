import { cn } from "../lib/utils.js";

/*
 * The toolbar's size tokens (J2): CSS variables a host sets once, beside its colour tokens,
 * to give the data view's toolbar its own density. Each is read with today's value as its
 * fallback, so nothing changes until one is set. They are applied where the TOOLBAR draws its
 * controls — on its own wrappers and as `className` on the kit's `Input` / `Button` /
 * `Segmented` — so a host's kit (`UdcUiProvider`) follows them too. The list with defaults is
 * in tokens.css and the README ("Toolbar tokens").
 *
 * One token may have different fallbacks at different places: `--udc-toolbar-control-height`
 * is 32 px for the search box and the paging toggle by default, 28 px for the chips and the
 * Filter button, which is what each of them measures today.
 */

/** The gap between the toolbar's groups (search, chips, the end group): 8 px. */
export const TOOLBAR_GAP = "udc:gap-[var(--udc-toolbar-gap,0.5rem)]";

/** A filter chip and the Filter button: 28 px high, 12 px / 16 px text. */
export const TOOLBAR_CONTROL = cn(
  "udc:h-[var(--udc-toolbar-control-height,1.75rem)]",
  "udc:text-[length:var(--udc-toolbar-font-size,0.75rem)]",
  "udc:leading-[var(--udc-toolbar-line-height,1rem)]",
);

/**
 * The pages / infinite toggle when it stands in the toolbar: the control 32 px high, its
 * segments 4 px less (the control's inset) and twice `--udc-segmented-border-width` less
 * (0 by default), so a bordered toggle stays as high as the search box; 12 px / 16 px text.
 */
export const TOOLBAR_TOGGLE = cn(
  "udc:h-[var(--udc-toolbar-control-height,2rem)]",
  "udc:[&_button]:h-[calc(var(--udc-toolbar-control-height,2rem)-0.25rem-2*var(--udc-segmented-border-width,0px))]",
  "udc:[&_button]:text-[length:var(--udc-toolbar-font-size,0.75rem)]",
  "udc:[&_button]:leading-[var(--udc-toolbar-line-height,1rem)]",
);

/** The row count: muted, 12 px (the line height stays 16 px). */
export const COUNT_TEXT = cn(
  "udc:text-[length:var(--udc-count-font-size,0.75rem)] udc:leading-4",
  "udc:text-[color:var(--udc-count-color,var(--muted-foreground))]",
);

/** The search box's radius: `--udc-search-radius`, by default the kit's `rounded-md`. */
const SEARCH_RADIUS = "udc:rounded-[var(--udc-search-radius,calc(var(--radius)*0.75))]";

/**
 * The search box's wrapper: its width, and the shadow around the input. The shadow is drawn
 * here, not on the input: there it would share `box-shadow` with the focus ring, and
 * `--udc-search-shadow: none` would make the whole list invalid and take the ring with it.
 */
export const SEARCH_WRAPPER = cn(
  "udc:w-[var(--udc-search-width,18rem)]",
  "udc:[box-shadow:var(--udc-search-shadow,0_1px_2px_0_#0000000d)]",
  SEARCH_RADIUS,
);

/**
 * The search box's magnifier (N9): its size (`--udc-search-icon-size`, width and height) and
 * its distance from the box's left edge (`--udc-search-icon-inset`). Unset: 16 px at 10 px.
 * The text after it starts at `--udc-search-inset`, which a host moves with them.
 */
export const SEARCH_ICON = cn(
  "udc:size-[var(--udc-search-icon-size,1rem)]",
  "udc:left-[var(--udc-search-icon-inset,0.625rem)]",
);

/**
 * The search input: the toolbar's control height and type, the search's ground, line,
 * radius and text inset. Unset, each is the default kit's value (32 px, 13 px, `--surface`,
 * `--input`, `rounded-md`, 32 px); the line height is inherited, as it is today. The kit's
 * field tokens (`--udc-field-*`, O4) do not reach it: each is replaced here, the padding by
 * SearchBox's `p-0` before these and `SEARCH_INPUT_END` after them.
 */
export const SEARCH_INPUT = cn(
  "udc:h-[var(--udc-toolbar-control-height,2rem)]",
  "udc:text-[length:var(--udc-toolbar-font-size,13px)]",
  "udc:leading-[var(--udc-toolbar-line-height,inherit)]",
  "udc:bg-[color:var(--udc-search-bg,var(--surface))]",
  "udc:border-[color:var(--udc-search-border,var(--input))]",
  "udc:shadow-none",
  SEARCH_RADIUS,
  "udc:pl-[var(--udc-search-inset,2rem)]",
);

/**
 * P11: the search input's end padding, `--udc-search-inset-end` (unset: 2rem, 0.23.0's `pr-8`).
 * While the clear button shows (the box has text) it is at least the button's room, 2rem, so the
 * text never runs under the ×.
 */
export const SEARCH_INPUT_END = "udc:pr-[var(--udc-search-inset-end,2rem)]";
export const SEARCH_INPUT_END_CLEAR = "udc:pr-[max(2rem,var(--udc-search-inset-end,2rem))]";
