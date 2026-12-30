import { type ReactNode, useState } from "react";
import { PlannerLinkContext, PlannerLinkStore } from "./link.js";

export interface UdcPlannerLinkProps {
  /** Anything; every planner mounted in it is linked, one in another's dock too. */
  children?: ReactNode;
}

/**
 * Links every planner mounted under it, of whatever collections: a day of one always stands under
 * the same day of the other. They share the strip of days (and the weeks loaded at its ends), the
 * sideways scroll, the row heads' width, the preset, the Day's days, `focusRange`'s marks and
 * today; each keeps its rows, its scroll up and down, its toolbar and its head
 * (`planner.head: false` draws none).
 *
 * The first planner in the document leads: its view's `planner_options` set the strip and its URL
 * state the preset. A planner that unmounts leaves the others where they were; one that mounts
 * joins them there. The planners need the same width, the same left edge and one time zone (a
 * development build warns). A provider in a provider starts a group of its own.
 */
export function UdcPlannerLink({ children }: UdcPlannerLinkProps) {
  const [link] = useState(() => new PlannerLinkStore());
  return <PlannerLinkContext.Provider value={link}>{children}</PlannerLinkContext.Provider>;
}
