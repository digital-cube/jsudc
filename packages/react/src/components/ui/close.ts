/*
 * P12 (TCK9T9HH2F): the × button the kit's `DialogContent` and `SheetContent` share. tokens.css
 * ("Dialog tokens") documents its tokens; no sheet of the library declares them, so a value a
 * host puts on `:root` / `.dark` reaches the portalled panel through inheritance, and one put on
 * a panel (its className / style) reaches that panel's ×. Each falls back to 0.23.0's drawing:
 * a 16 px icon in a 4 px padding, muted, the hover ground behind it on hover. Every class is
 * written out whole: Tailwind finds them by reading this file.
 *
 *   --udc-close-size      the icon [1rem]
 *   --udc-close-padding   around the icon, inside the button: 0 leaves a bare icon [0.25rem]
 *   --udc-close-opacity   at rest; 1 on hover and on keyboard focus [1]
 *   --udc-close-hover-bg  the ground on hover; transparent for none [var(--hover)]
 *
 * Where the icon stands is the panel's: `--udc-dialog-close-inset`, `--udc-sheet-close-inset`.
 */

/** The button: the focus ring stays whatever the tokens say. */
export const CLOSE_BUTTON =
  "udc:rounded-md udc:p-[var(--udc-close-padding,0.25rem)] udc:text-muted-foreground udc:opacity-[var(--udc-close-opacity,1)] udc:outline-none udc:hover:bg-[color:var(--udc-close-hover-bg,var(--hover))] udc:hover:text-foreground udc:hover:opacity-100 udc:focus-visible:opacity-100 udc:focus-visible:ring-2 udc:focus-visible:ring-ring";

/** The × icon inside it. */
export const CLOSE_ICON = "udc:size-[var(--udc-close-size,1rem)]";
