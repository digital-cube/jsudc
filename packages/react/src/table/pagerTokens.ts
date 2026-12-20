import { cn } from "../lib/utils.js";

/*
 * The pager's and the footer bar's tokens (O3), and the blank cell's dash (O5): CSS variables a
 * host sets once, beside its colour tokens. Each is read with 0.22.0's value as its fallback, so
 * nothing changes until one is set. They are applied where jsudc draws the control — on the
 * pager's own boxes and as `className` on the kit's `Button` — so a host's kit (`UdcUiProvider`)
 * follows them too. The list with defaults is in tokens.css and the README ("Pager and footer
 * tokens"). Every class is written out whole: Tailwind finds them by reading this file.
 *
 * The footer bar is the pager's row and Infinite's last line (inline or pinned, O2). One token
 * has different fallbacks there, each what that bar measures today: `--udc-footer-height` is a
 * 2.75rem min height for the pager and the pinned line, a 3rem height for the inline line. A
 * host that wants them apart sets the token on the line itself:
 * `[data-part="infinite-footer"] { --udc-footer-height: 41px }`.
 */

/** The footer bar's text, the range and "Page N of M": `--udc-pager-fg`, muted. */
const PAGER_FG = "udc:text-[color:var(--udc-pager-fg,var(--muted-foreground))]";

/**
 * The pager's row: min height 2.75rem, padding 0.25rem 0.75rem. Compact (N1), 0.5rem 0.75rem;
 * its two lines keep their own 0.5rem gap, `--udc-footer-padding` sets only the box around them.
 */
export const PAGER_BAR = cn(
  "udc:min-h-[var(--udc-footer-height,2.75rem)]",
  "udc:p-[var(--udc-footer-padding,0.25rem_0.75rem)]",
  PAGER_FG,
);
export const PAGER_BAR_COMPACT = "udc:p-[var(--udc-footer-padding,0.5rem_0.75rem)]";

/** The page buttons' row: 2 px apart. */
export const PAGER_PAGES_GAP = "udc:gap-[var(--udc-pager-gap,0.125rem)]";

/** Every button of the pager: its corners, by default the kit's `rounded-md`. */
export const PAGER_RADIUS = "udc:rounded-[var(--udc-pager-radius,calc(var(--radius)*0.75))]";

/**
 * Previous / Next (and First / Last): their colour (the ghost button's muted, which still turns
 * `--foreground` on hover) and their chevron (16 px).
 */
export const PAGER_NAV = cn(
  PAGER_RADIUS,
  "udc:text-[color:var(--udc-pager-nav-fg,var(--muted-foreground))]",
  "udc:[&_svg]:size-[var(--udc-pager-icon-size,1rem)]",
);

/** Previous / Next with their word (N3): chevron ↔ word, 4 px. */
export const PAGER_NAV_GAP = "udc:gap-[var(--udc-pager-nav-gap,0.25rem)]";

/**
 * Previous / Next with their word (P8): `--udc-pager-nav-px` is the padding on both sides. Unset,
 * 0.23.0's asymmetric 6 px on the chevron's side and 10 px on the word's.
 */
export const PAGER_NAV_PREV_PX =
  "udc:pl-[var(--udc-pager-nav-px,0.375rem)] udc:pr-[var(--udc-pager-nav-px,0.625rem)]";
export const PAGER_NAV_NEXT_PX =
  "udc:pl-[var(--udc-pager-nav-px,0.625rem)] udc:pr-[var(--udc-pager-nav-px,0.375rem)]";

/**
 * The current page as `current: "outline"`: the outline button's line (`--border-strong` at
 * 80%) and shadow (`shadow-xs`). The shadow goes through Tailwind's shadow so the focus ring
 * still composes with it.
 */
export const PAGER_CURRENT_OUTLINE = cn(
  "udc:border-[color:var(--udc-pager-current-border,color-mix(in_oklab,var(--border-strong)_80%,transparent))]",
  "udc:shadow-[shadow:var(--udc-pager-current-shadow,0_1px_2px_0_#0000000d)]",
);

/**
 * Infinite's last line. Inline: 3rem high, no padding. Pinned (O2): the pager's bar, a 2.75rem
 * min height and 0 0.75rem. Its text: `--udc-footer-fg`, muted.
 */
const FOOTER_FG = "udc:text-[color:var(--udc-footer-fg,var(--muted-foreground))]";
export const INFINITE_FOOTER_INLINE = cn(
  "udc:h-[var(--udc-footer-height,3rem)]",
  "udc:p-[var(--udc-footer-padding,0)]",
  FOOTER_FG,
);
export const INFINITE_FOOTER_PINNED = cn(
  "udc:min-h-[var(--udc-footer-height,2.75rem)]",
  "udc:p-[var(--udc-footer-padding,0_0.75rem)]",
  FOOTER_FG,
);

/** The blank cell's "—" (O5): `--udc-cell-empty-color`, by default `--muted-foreground` at 50%. */
export const CELL_EMPTY =
  "udc:text-[color:var(--udc-cell-empty-color,color-mix(in_oklab,var(--muted-foreground)_50%,transparent))]";
