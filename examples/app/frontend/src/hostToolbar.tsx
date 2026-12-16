import type { FilterNode } from "@jsudc/core";
import { type DataViewHostCount, UdcDataView, useI18n, useUdcFieldValues } from "@jsudc/react";
import { useState } from "react";
import { useSearchParams } from "react-router";

const ACTIVE = { field: "active", op: "eq", value: true } as const;

/**
 * `/host-toolbar/companies` (0.19.0, J1-J3): a host page around the companies view. Its own
 * title says how many companies match (`onCount`), an "Active only" switch of the host's
 * stands right after the search (`toolbarAfterSearch`) and sets the view's `filter`, and the
 * search waits as the URL says: `?debounce=0` searches on every keystroke, left out the
 * view's 300 ms. `?toolbar=off` draws no toolbar at all: the title still counts. Under 640 px
 * the search takes a line of its own (`.host-toolbar` in index.css, by `data-part`).
 *
 * L6 + L7: an "Overview" button of the host's stands before the "Table columns" menu and the
 * paging toggle (`toolbarBeforePaging`); with a search on, the count says how many of all the
 * companies match ("12 of 200 rows match", `countUnfiltered`). The host's "Active only" is its
 * scope: "of 174" then.
 *
 * L8: an "Industry" chip of the host's, fed by `useUdcFieldValues` (`distinct` on the server):
 * "Any industry" and every industry found, with how many companies hold it, under the host's
 * own "Active only". Picking one ANDs `industry = …` into the view's `filter`.
 */
export function HostToolbarRoute() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [activeOnly, setActiveOnly] = useState(false);
  const [count, setCount] = useState<DataViewHostCount | null>(null);
  const [calls, setCalls] = useState(0);
  const [overview, setOverview] = useState(0);
  const debounce = params.get("debounce");
  const toolbarOff = params.get("toolbar") === "off";
  const shown = count ? (count.total ?? count.loaded) : "…";
  const [industry, setIndustry] = useState<string | null>(null);
  const industries = useUdcFieldValues({
    collection: "companies",
    field: "industry",
    counts: true,
    ...(activeOnly ? { filter: ACTIVE } : {}),
  });
  const parts: FilterNode[] = [
    ...(activeOnly ? [ACTIVE] : []),
    ...(industry === null ? [] : [{ field: "industry", op: "eq" as const, value: industry }]),
  ];
  const filter: FilterNode | undefined =
    parts.length === 0 ? undefined : parts.length === 1 ? parts[0] : { and: parts };
  return (
    <div className="host-toolbar flex min-h-0 flex-1 flex-col" data-testid="host-toolbar-page">
      <div className="flex items-center gap-3 px-6 pt-5">
        <h2 className="text-lg font-semibold tracking-tight" data-testid="host-title">
          {t("COLLECTIONS", "companies")} ({shown})
        </h2>
        <span className="text-xs text-muted-foreground" data-testid="host-count-calls">
          {calls}
        </span>
        {toolbarOff ? (
          <button
            type="button"
            data-testid="host-active-outside"
            className="ml-auto rounded-md border border-border px-2 py-1 text-xs"
            onClick={() => setActiveOnly((on) => !on)}
          >
            {activeOnly ? "All companies" : "Active only"}
          </button>
        ) : null}
      </div>
      <UdcDataView
        collection="companies"
        chrome={{ header: false, ...(toolbarOff ? { toolbar: false } : {}) }}
        {...(filter ? { filter } : {})}
        {...(debounce === null ? {} : { searchDebounceMs: Number(debounce) })}
        countUnfiltered
        toolbarBeforePaging={
          <button
            type="button"
            data-testid="host-overview"
            data-opened={overview}
            className="h-6 rounded-md border border-border px-2 text-xs"
            onClick={() => setOverview((n) => n + 1)}
          >
            Overview
          </button>
        }
        onCount={(c) => {
          setCount(c);
          setCalls((n) => n + 1);
        }}
        toolbarAfterSearch={
          <>
            <label className="flex items-center gap-1.5 text-xs" data-testid="host-active-only">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
              />
              Active only
            </label>
            {industries.supported === false ? null : (
              <select
                aria-label="Industry"
                data-testid="host-industry"
                data-loading={industries.isLoading || undefined}
                className="h-6 rounded-md border border-border bg-background px-1 text-xs"
                value={industry ?? ""}
                onChange={(e) => setIndustry(e.target.value === "" ? null : e.target.value)}
              >
                <option value="">Any industry</option>
                {industries.values.map((v) => (
                  <option
                    key={String(v.value)}
                    value={String(v.value)}
                    data-count={v.count}
                  >{`${String(v.value)} (${v.count ?? 0})`}</option>
                ))}
              </select>
            )}
          </>
        }
      />
    </div>
  );
}
