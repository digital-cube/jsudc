// Links between collections without the History API or a provider (React Native 2/19): the
// host's `UdcLinks` and the address of a collection opened with a filter.
import type { FilterNode } from "@jsudc/core";
import { encodeFilterParam, PARAM } from "../data-view/urlState.js";

/**
 * How the library links from one collection to another (a lookup cell, a
 * `row_link`): the address of a collection's view, and how to go there
 * without a reload. The library knows no routes of its own, so the host says
 * where `<UdcDataView collection>` is mounted.
 * @experimental
 */
export interface UdcLinks {
  /**
   * The address of `collection`'s view with `search` as its query string, or
   * `null` when the host has no view of `collection`: a lookup chip or label
   * to it is then plain text (a click on it falls through to the row), and a
   * `row_link` to it does nothing.
   */
  href(collection: string, search: URLSearchParams): string | null;
  /** Go to `href` inside the app. */
  navigate(href: string): void;
}

/**
 * The address of `collection` opened with `filter` as its filter tree (`?f=`);
 * `null` when the host has no view of `collection` (`UdcLinks.href`).
 * @experimental
 */
export function filterHref(links: UdcLinks, collection: string, filter: FilterNode): string | null {
  const search = new URLSearchParams();
  const f = encodeFilterParam(filter);
  if (f) search.set(PARAM.filter, f);
  return links.href(collection, search);
}
