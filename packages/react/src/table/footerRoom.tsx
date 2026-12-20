import type { UdcDataViewFooterPlacement } from "../data-view/chrome.js";
import { useDataViewPagerOptions } from "../data-view/pagerContext.js";

/** A renderer's `footerPlacement` prop: an unknown word, or none, is `inline`, as in 0.22. */
export function footerPlacementOf(
  placement: UdcDataViewFooterPlacement | undefined,
): UdcDataViewFooterPlacement {
  return placement === "pinned" || placement === "after-rows" ? placement : "inline";
}

/**
 * P1 (0.24.0): how the table's and the cards' footer stands, from `footerPlacement`, the view's
 * height and whether a footer (Infinite's bar or the pager) is drawn at all.
 *
 * `afterRows`: `"after-rows"` under `"fill"` with a footer drawn. The scroller then takes its
 * rows' height (and shrinks, `min-h-0`, when they are more than the frame holds), the footer
 * comes right under it, and a `FooterRoom` under the footer takes what is left of the frame: the
 * frame keeps its height and the bar follows the rows until they fill it, then stands at the
 * frame's foot as `pinned` does. With no footer drawn (no rows yet, the empty state, an error)
 * the scroller fills the frame as under `"fill"`.
 *
 * `centerPager`: `chrome.pager.afterRows: "center"` in `pages` mode: a room above the pager too,
 * so it stands in the middle of the room between the last row and the frame's foot.
 */
export function useFooterLayout({
  placement,
  fill,
  drawn,
  pages,
}: {
  placement: UdcDataViewFooterPlacement;
  /** The view's height is `"fill"` (neither `"fit"` nor `"content"`). */
  fill: boolean;
  /** A footer is drawn: Infinite's bar or the pager. */
  drawn: boolean;
  /** `pages` mode: the footer is the pager. */
  pages: boolean;
}): { afterRows: boolean; centerPager: boolean } {
  const pager = useDataViewPagerOptions();
  const afterRows = placement === "after-rows" && fill && drawn;
  return { afterRows, centerPager: afterRows && pages && pager.afterRows === "center" };
}

/**
 * P1 (0.24.0): the frame's room under (or, with the pager centred, also above) an `after-rows`
 * footer. Empty, with no ground of its own: the frame's border and ground run on to its foot.
 * Basis 0, so it gives way to the rows before the scroller does.
 */
export function FooterRoom({ edge }: { edge: "above" | "below" }) {
  return (
    <div
      aria-hidden
      data-testid={`footer-room-${edge}`}
      data-part="footer-room"
      data-edge={edge}
      className="udc:min-h-0 udc:flex-1"
    />
  );
}
