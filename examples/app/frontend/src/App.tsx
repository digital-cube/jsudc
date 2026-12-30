import { UdcClient } from "@jsudc/core/client";
import {
  createUdcQueryClient,
  ErrorState,
  ThemeProvider,
  TimezoneProvider,
  UdcDataView,
  UdcI18nProvider,
  UdcProvider,
  useI18n,
  useUdcCollections,
} from "@jsudc/react";
import { UdcReactRouterUrlState } from "@jsudc/react/react-router";
import { Spinner, Toaster, TooltipProvider } from "@jsudc/react/ui";
import { EXAMPLE_MESSAGES } from "@jsudc/shared/messages";
import { QueryClientProvider } from "@tanstack/react-query";
import { InfinityIcon, Table } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams, useSearchParams } from "react-router";
import { BareRecordPageRoute } from "./bareRecordPage";
import { ColumnOrderRoute } from "./columnOrder";
import { FooterFitRoute } from "./footerFit";
import { HostColumnsRoute } from "./hostColumns";
import { HostEmptyRoute } from "./hostEmpty";
import { HostSelectionRoute } from "./hostSelection";
import { HostToolbarRoute } from "./hostToolbar";
import { EXAMPLE_ICONS } from "./icons";
import { EXAMPLE_CELLS } from "./mail/cells";
import { demoUserHeaders, subscribeDemoUser, useDemoUser } from "./mail/demoUser";
import { MailPage } from "./mail/MailPage";
import { SIGNED_OUT_EVENT } from "./mail/UserSwitch";
import { PinnedColumnsRoute } from "./pinnedColumns";
import { DockPlanner } from "./planner/DockPlanner";
import { LinkedPlanners } from "./planner/LinkedPlanners";
import { RowsPlanner } from "./planner/RowsPlanner";
import { ScrollFrameDemo } from "./planner/ScrollFrameDemo";
import { WorkOrdersPlanner } from "./planner/WorkOrdersPlanner";
import { RecordPageRoute } from "./recordPage";
import { EXAMPLE_RENDERERS } from "./renderers";
import { SelectControlRoute } from "./selectControl";
import { AboutPage } from "./shell/AboutPage";
import { AppShell } from "./shell/AppShell";
import { ExamplesPage } from "./shell/ExamplesPage";
import { useTicketsKanban } from "./ticketsKanban";
import { ToolbarWrapRoute } from "./toolbarWrap";
import { UiKitPage } from "./uiKit";

/** `/`: the first collection the server lists. */
function FirstCollection() {
  const { t } = useI18n();
  const collections = useUdcCollections();
  if (collections.error) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <ErrorState error={collections.error} onRetry={() => void collections.refetch()} />
      </div>
    );
  }
  const first = collections.data?.collections[0];
  if (first) return <Navigate to={`/udc/${first.name}`} replace />;
  return (
    <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
      {collections.data ? t("APP", "NO_COLLECTIONS") : <Spinner />}
    </div>
  );
}

/** Where a lookup link and a `row_link` go: the collection route below. */
const collectionPath = (collection: string) => `/udc/${collection}`;

/** O6: `?lanesNarrow=grid` keeps the lanes board's grid in a phone-width container. */
const LANES_GRID = { lanesNarrow: "grid" } as const;

function CollectionRoute() {
  const { collection = "" } = useParams();
  const [search] = useSearchParams();
  // The tickets board's host channel: a confirmation before a ticket enters Done.
  const tickets = useTicketsKanban();
  const lanesGrid = search.get("lanesNarrow") === "grid";
  // Keyed: switching collections starts from a fresh view, not the old one's edit state.
  return collection === "tickets" ? (
    <>
      <UdcDataView
        key={collection}
        collection={collection}
        kanban={tickets.kanban}
        {...(lanesGrid ? { kanbanLanes: LANES_GRID } : {})}
      />
      {tickets.dialog}
    </>
  ) : (
    <UdcDataView key={collection} collection={collection} />
  );
}

/**
 * `/layout/:collection` (J1): the same view with the toolbar as a row of its own on the page,
 * before the bordered frame that holds only the renderer, and the pages / infinite toggle in
 * that toolbar: `chrome={{ toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" }}`.
 */
const SPLIT_CHROME = { toolbarPlacement: "outside", pagingTogglePlacement: "toolbar" } as const;

function LayoutRoute() {
  const { collection = "" } = useParams();
  const tickets = useTicketsKanban();
  return collection === "tickets" ? (
    <>
      <UdcDataView
        key={collection}
        collection={collection}
        chrome={SPLIT_CHROME}
        kanban={tickets.kanban}
      />
      {tickets.dialog}
    </>
  ) : (
    <UdcDataView key={collection} collection={collection} chrome={SPLIT_CHROME} />
  );
}

/**
 * `/pager/:collection` (N2–N5, 0.22.0): the plain view in pages mode with vivex-crm-app's
 * `chrome.pager`: the current page outlined, no First / Last, "‹ Previous" / "Next ›" with their
 * word, no "per page" and no "Page N of M", every page up to 7. 20 rows a page, so a list of a
 * few hundred rows shows the window's gaps.
 */
const PAGER_CHROME = {
  pager: {
    current: "outline",
    ends: false,
    navLabels: true,
    perPage: false,
    status: false,
    window: { all: 7 },
  },
} as const;

/**
 * P9 (0.24.0): `?icons=design` gives the paging toggle vivex-crm-app's icons (lucide's `Table`
 * for Pages, `Infinity` for Infinite); `?icons=none` draws the two labels alone.
 */
const TOGGLE_ICONS = {
  design: { pages: <Table data-testid="toggle-icon-pages" />, infinite: <InfinityIcon /> },
  none: { pages: null, infinite: null },
} as const;

/*
 * N1 (0.22.0): `?pane=420` draws the view in a pane that many px wide (a list beside a detail
 * at a wide window: the pager measures its own box, so it is compact there too), and
 * `?pager=default` leaves `chrome.pager` out (0.21's pager: First / Last, "per page", status).
 * P9: `?icons=design | none` (TOGGLE_ICONS).
 */
function PagerRoute() {
  const { collection = "" } = useParams();
  const [search] = useSearchParams();
  const pane = Number(search.get("pane")) || 0;
  const icons = search.get("icons");
  const pagingToggleIcons =
    icons === "design" || icons === "none" ? TOGGLE_ICONS[icons] : undefined;
  const base = search.get("pager") === "default" ? {} : PAGER_CHROME;
  const view = (
    <UdcDataView
      key={collection}
      collection={collection}
      chrome={pagingToggleIcons ? { ...base, pagingToggleIcons } : base}
      pagingMode="pages"
      pageSize={20}
    />
  );
  return pane > 0 ? (
    <div data-testid="pager-pane" className="flex min-h-0 flex-1 flex-col" style={{ width: pane }}>
      {view}
    </div>
  ) : (
    view
  );
}

/**
 * `/page-size/:collection` (N6, 0.22.0): vivex-crm-app's two sizes. Pages shows 10 rows a page
 * (`pagesPageSize`), Infinite (the companies view's default) loads the view's
 * `page_size_default`, 50, at a time; the toggle switches between them.
 */
function PageSizeRoute() {
  const { collection = "" } = useParams();
  return <UdcDataView key={collection} collection={collection} pagesPageSize={10} />;
}

/**
 * `/density/:collection` (J2): the `/layout` view inside a wrapper that sets the toolbar's
 * density tokens (`.toolbar-density` in index.css): 28 px controls, 12 px text, a quiet
 * search box and a muted count. `display: contents`, so the wrapper adds no box of its own.
 */
function DensityRoute() {
  return (
    <div className="toolbar-density contents" data-testid="toolbar-density">
      <LayoutRoute />
    </div>
  );
}

/**
 * `/header/:collection` (J3): the plain view inside a wrapper that sets the table's header and
 * cell tokens (`.table-header-design` in index.css: a 40 px header, 600 weight, a lighter
 * ground with an inset line, 16 px cell padding, `--link` arrows, `--input` dividers), with
 * the sort icon visible at rest and column dividers on. `display: contents`, no box of its own.
 */
function HeaderRoute() {
  const { collection = "" } = useParams();
  return (
    <div className="table-header-design contents" data-testid="table-header-design">
      <UdcDataView key={collection} collection={collection} sortIndicator="always" columnDividers />
    </div>
  );
}

/**
 * `/sort-user/:collection` (P10, 0.24.0): the plain view with `sortIndicator="user"`. A view with
 * a `default_sort` (faults: `week` descending, `?tab=table`) marks no column at rest while its
 * rows come in that order; the arrow shows on hover and once the user sorts otherwise.
 */
function SortUserRoute() {
  const { collection = "" } = useParams();
  return <UdcDataView key={collection} collection={collection} sortIndicator="user" />;
}

/**
 * `/activate/:collection` (J10): the plain view with `onRowActivate`; the host writes the
 * activated row's name (or id) and how many activations it saw under the view, so a spec can
 * tell that a click on a cell's own trigger (`data-row-activate="false"`) activated nothing.
 */
function ActivateRoute() {
  const { collection = "" } = useParams();
  const [seen, setSeen] = useState<{ last: string; count: number }>({ last: "", count: 0 });
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="px-6 pt-3 text-xs text-muted-foreground">
        Activated:{" "}
        <span data-testid="host-activated" data-count={seen.count}>
          {seen.last}
        </span>
      </p>
      <UdcDataView
        key={collection}
        collection={collection}
        onRowActivate={(row) =>
          setSeen((s) => ({ last: String(row.name ?? row.__meta.id), count: s.count + 1 }))
        }
      />
    </div>
  );
}

/**
 * `/dates/:collection` (J6): the plain view under an i18n provider with one date and one
 * datetime pattern for the whole app, as a design that writes `13/04/2022` and
 * `07/12/2026, 01:23` everywhere asks: every table cell, kanban card, detail dialog and filter
 * pill shows them, without a `date_format` transform on each column. A column with its own
 * (`companies.founded`: `DD.MM.YYYY`) keeps it. The inner provider follows the outer's locale,
 * so the header's language switch still applies.
 */
function DatesRoute() {
  const { locale, setLocale } = useI18n();
  return (
    <UdcI18nProvider
      locale={locale}
      onLocaleChange={setLocale}
      messages={EXAMPLE_MESSAGES}
      dateFormat="DD/MM/YYYY"
      dateTimeFormat="DD/MM/YYYY, HH:mm"
    >
      <div className="contents" data-testid="date-patterns">
        <CollectionRoute />
      </div>
    </UdcI18nProvider>
  );
}

/**
 * Live updates (0.5.0): one change-feed stream for the collections on screen,
 * so a view refetches when the server says its rows changed (the data view
 * shows "live" beside its freshness pill). The server fixes a stream's row
 * scope when it opens, from the `x-demo-user` it was opened with, and the
 * feed does not reopen when only the header function's answer changes — so
 * each demo user gets a stream of their own: keyed by the user, the provider
 * (and what it wraps) starts afresh on a switch, as the queries already do.
 */
function DemoUserFeed({ client, children }: { client: UdcClient; children: ReactNode }) {
  const [user] = useDemoUser();
  return (
    <UdcProvider key={user} client={client} changes>
      {children}
    </UdcProvider>
  );
}

export function App() {
  // `headers` is a function (@jsudc/core 0.4.0): called before every request, so it sends
  // whichever demo user the header's switcher has picked at that moment.
  const [client] = useState(
    () => new UdcClient({ httpUrl: import.meta.env.VITE_UDC_URL ?? "", headers: demoUserHeaders }),
  );
  // "Not signed in" from the server (the mailbox without a user): the shell's switcher lights up.
  const [queryClient] = useState(() =>
    createUdcQueryClient({
      onUnauthenticated: () => window.dispatchEvent(new Event(SIGNED_OUT_EVENT)),
    }),
  );
  // Another user is another mailbox: every cached answer was someone else's.
  useEffect(() => subscribeDemoUser(() => void queryClient.resetQueries()), [queryClient]);
  return (
    <ThemeProvider>
      <UdcI18nProvider messages={EXAMPLE_MESSAGES}>
        <TimezoneProvider>
          <UdcProvider
            client={client}
            renderers={EXAMPLE_RENDERERS}
            cells={EXAMPLE_CELLS}
            icons={EXAMPLE_ICONS}
          >
            <QueryClientProvider client={queryClient}>
              <TooltipProvider delayDuration={400}>
                <Toaster>
                  <BrowserRouter>
                    <UdcReactRouterUrlState collectionPath={collectionPath}>
                      <DemoUserFeed client={client}>
                        <Routes>
                          <Route element={<AppShell />}>
                            <Route index element={<FirstCollection />} />
                            <Route path="udc/:collection" element={<CollectionRoute />} />
                            <Route path="layout/:collection" element={<LayoutRoute />} />
                            <Route path="density/:collection" element={<DensityRoute />} />
                            <Route path="pager/:collection" element={<PagerRoute />} />
                            <Route path="page-size/:collection" element={<PageSizeRoute />} />
                            <Route path="header/:collection" element={<HeaderRoute />} />
                            <Route path="sort-user/:collection" element={<SortUserRoute />} />
                            <Route path="dates/:collection" element={<DatesRoute />} />
                            <Route path="activate/:collection" element={<ActivateRoute />} />
                            <Route path="host-toolbar/companies" element={<HostToolbarRoute />} />
                            <Route path="toolbar-wrap/companies" element={<ToolbarWrapRoute />} />
                            <Route path="footer-fit/companies" element={<FooterFitRoute />} />
                            <Route path="host-empty/companies" element={<HostEmptyRoute />} />
                            <Route path="host-columns/companies" element={<HostColumnsRoute />} />
                            <Route path="column-order/:collection" element={<ColumnOrderRoute />} />
                            <Route
                              path="pinned-columns/:collection"
                              element={<PinnedColumnsRoute />}
                            />
                            <Route
                              path="host-selection/companies"
                              element={<HostSelectionRoute />}
                            />
                            <Route
                              path="select-control/:collection"
                              element={<SelectControlRoute />}
                            />
                            <Route path="record/companies" element={<RecordPageRoute />} />
                            <Route path="record/bare" element={<BareRecordPageRoute />} />
                            <Route path="mail" element={<MailPage />} />
                            <Route path="examples" element={<ExamplesPage />} />
                            <Route path="scroll-frame" element={<ScrollFrameDemo />} />
                            <Route path="planner" element={<WorkOrdersPlanner />} />
                            <Route path="planner/dock" element={<DockPlanner />} />
                            <Route path="planner/linked" element={<LinkedPlanners />} />
                            <Route path="planner/rows" element={<RowsPlanner />} />
                            <Route path="ui-kit" element={<UiKitPage />} />
                            <Route path="about" element={<AboutPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                          </Route>
                        </Routes>
                      </DemoUserFeed>
                    </UdcReactRouterUrlState>
                  </BrowserRouter>
                </Toaster>
              </TooltipProvider>
            </QueryClientProvider>
          </UdcProvider>
        </TimezoneProvider>
      </UdcI18nProvider>
    </ThemeProvider>
  );
}
