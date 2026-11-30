// @jsudc/react/headless: the hooks and models with no markup, for a host that draws its own
// renderer (Material, Ant, plain HTML) on the same data, filters and URL state. No JSX, no
// CSS and no renderer peer is reachable from here (test/entries.test.ts walks the imports):
// it needs only `react`, `@tanstack/react-query` and `@jsudc/core`.

// Row selection (ids, or all that match except some) and what runs a bulk action (0.5.0).
export * from "./actions/bulk.js";
// The actions one row offers (`row_action_defs` / `row_actions`, filtered by `when`) (0.5.0).
export * from "./actions/row.js";
// Can the device hover: what turns the `hover` row actions display into `menu` on touch (0.8.1).
export * from "./actions/useCanHover.js";
// Each renderer's model and state hook.
export * from "./calendar/model.js";
export * from "./calendar/useCalendarUrl.js";
export * from "./cards/cardModel.js";
export * from "./cells/registry.js";
export * from "./chart/model.js";
export * from "./chart/useChartWindow.js";
export * from "./chart/window.js";
// The data view's state: tab, search, chips, filter tree, sort, paging, in the URL.
export * from "./data-view/compose.js";
export * from "./data-view/folder.js";
export * from "./data-view/liveView.js";
export * from "./data-view/urlState.js";
export * from "./data-view/useDataViewState.js";
export * from "./kanban/model.js";
export * from "./kanban/persist.js";
export * from "./kanban/useKanbanBoard.js";
// Where preferences are kept (paging mode, tree expand, time zone, theme, locale): `localStorage`
// unless a host replaces it, e.g. on React Native (experimental).
export { getUdcStorage, setUdcStorage, type UdcStorage } from "./lib/storage.js";
export * from "./lookup/label.js";
export * from "./lookup/options.js";
export * from "./lookup/useUdcLookup.js";
export * from "./map/model.js";
// Which renderer draws a tab (the registry holds components, but this module imports none). The
// platform-neutral forms: generic in the renderer's props and icon, so no web type (no
// lucide-react) is reached; the root entry has them typed with the web's `RendererDefinition`.
export * from "./renderers/base.js";
export * from "./renderers/context.js";
export * from "./renderers/registry.js";
// Row activation and keyboard movement over a list of rows.
export * from "./rows/useRowActivation.js";
export * from "./rows/useRowSelection.js";
export * from "./table/format.js";
export * from "./table/style.js";
export * from "./table/transforms.js";
// Long lists (0.5.0): the arithmetic of the table's row window, for a host renderer.
export * from "./table/useRowWindow.js";
// Time zones: the display zone preference and the zoned formatting.
export * from "./time/timezone.js";
export * from "./time/zoned.js";
export * from "./tree/expand.js";
// The tree's drop plan shares its names with the kanban's: prefixed here.
export {
  type BuiltTree,
  buildTree,
  canDrop,
  type DropPlan as TreeDropPlan,
  type DropTarget,
  dropId,
  dropParent,
  findMatchRanges,
  highlightParts,
  i18nKey,
  idOf,
  lazyChildrenQuery,
  lazyRootsQuery,
  numberOf,
  parentLookup,
  parentOf,
  parseDropId,
  planDrop as planTreeDrop,
  REPLY_AUTHOR,
  reparentRequest,
  replyRow,
  rootCondition,
  searchExpansion,
  siblingsQuery,
  sortSiblings,
} from "./tree/model.js";
// The client context and the hooks over @jsudc/core's client.
export {
  UdcChangeFeed,
  type UdcChangeFeedOptions,
  type UdcChangeFeedStatus,
} from "./udc/changeFeed.js";
export {
  UdcChangeFeedContext,
  type UdcChangesResult,
  type UseUdcChangesOptions,
  useUdcChangeFeed,
  useUdcChanges,
} from "./udc/changes.js";
export * from "./udc/client.js";
export * from "./udc/hooks.js";
export * from "./udc/keys.js";
export * from "./url-state/adapter.js";
export * from "./url-state/adapters.js";
export * from "./url-state/UrlState.js";
