import { type RefObject, useEffect } from "react";
import type { UdcCollectionResult } from "../udc/hooks.js";

/**
 * Infinite mode: when `sentinel` (an element under the last row or card)
 * comes within 240 px of the bottom of the scrolling `root`, ask for the
 * next page. The table and the cards share it. `root` `null` (N11, `height="content"` with no
 * `maxRows`: the list is in the page's flow and does not scroll itself): the viewport, clipped by
 * any scrolling ancestor, is the root.
 */
export function useInfiniteSentinel(
  enabled: boolean,
  root: RefObject<HTMLElement | null> | null,
  sentinel: RefObject<HTMLElement | null>,
  data: Pick<UdcCollectionResult, "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">,
): void {
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = data;
  useEffect(() => {
    if (!enabled) return;
    const el = sentinel.current;
    const rootEl = root ? root.current : null;
    if (!el || (root && !rootEl)) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { root: rootEl, rootMargin: "0px 0px 240px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, root, sentinel, hasNextPage, isFetchingNextPage, fetchNextPage]);
}
