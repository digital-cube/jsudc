import { createContext, type MouseEvent, type ReactNode, useContext } from "react";
import { filterHref, type UdcLinks } from "./linkModel.js";

export { filterHref, type UdcLinks };

/**
 * `/c/<collection>?…`, followed with the History API: `pushState`, then a
 * `popstate` event, which a router on the History API (react-router's
 * `BrowserRouter` among them) reads as a navigation.
 */
export const defaultUdcLinks: UdcLinks = {
  href: (collection, search) => {
    const qs = search.toString();
    return `/c/${encodeURIComponent(collection)}${qs ? `?${qs}` : ""}`;
  },
  navigate: (href) => {
    window.history.pushState(null, "", href);
    window.dispatchEvent(new PopStateEvent("popstate"));
  },
};

const UdcLinksContext = createContext<UdcLinks>(defaultUdcLinks);

/** Links to other collections through `links`; without it, `defaultUdcLinks`. */
export function UdcLinksProvider({ links, children }: { links: UdcLinks; children?: ReactNode }) {
  return <UdcLinksContext.Provider value={links}>{children}</UdcLinksContext.Provider>;
}

export function useUdcLinks(): UdcLinks {
  return useContext(UdcLinksContext);
}

/** A plain click navigates in the app; Cmd / Ctrl / Shift-click (and the middle button) open a new tab. */
export function followLink(
  e: Pick<MouseEvent, "metaKey" | "ctrlKey" | "shiftKey" | "button" | "preventDefault">,
  href: string,
  links: UdcLinks,
): void {
  e.preventDefault();
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
    window.open(href, "_blank", "noopener");
    return;
  }
  links.navigate(href);
}
