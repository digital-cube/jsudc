// Links between collections on native (spec 2026-11-30 §7.6): the web's `UdcLinks` contract.
// Without `links` there is no default (no `window.history`): a lookup draws as plain text and a
// `row_link` does nothing.
import type { UdcLinks } from "@jsudc/react/headless";
import { createContext, type ReactNode, useContext } from "react";

const LinksContext = createContext<UdcLinks | null>(null);

/** Sets the links below. `UdcProvider links` mounts one. */
export function UdcLinksProvider({ links, children }: { links: UdcLinks; children?: ReactNode }) {
  return <LinksContext.Provider value={links}>{children}</LinksContext.Provider>;
}

/** The host's links, `null` without them. */
export function useUdcLinks(): UdcLinks | null {
  return useContext(LinksContext);
}
