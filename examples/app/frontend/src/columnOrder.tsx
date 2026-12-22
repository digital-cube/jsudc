import { UdcDataView, useUdcTableColumns } from "@jsudc/react";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router";

const BUTTON =
  "rounded border border-border px-1.5 text-xs disabled:cursor-default disabled:opacity-40";

/**
 * A host's own columns menu, drawn in the view's toolbar from `useUdcTableColumns()`: ▲ / ▼ move
 * a column among the movable ones (`move`), "Reverse" sets a whole order (`setOrder`), "Reset"
 * puts the view's order and its first-visit hidden set back.
 */
function ArrangeMenu() {
  const state = useUdcTableColumns();
  if (!state?.orderEnabled) return null;
  const movable = state.columns.filter((c) => c.movable);
  return (
    <details className="relative" data-testid="arrange">
      <summary className="cursor-pointer rounded-md border border-border px-2 py-1 text-xs">
        Arrange
      </summary>
      <div className="absolute left-0 z-50 mt-1 w-56 rounded-md border border-border bg-surface p-2 text-xs shadow-lg">
        <ul>
          {state.columns.map((c) => {
            const i = movable.indexOf(c);
            return (
              <li
                key={c.id}
                data-testid={`arrange-item-${c.id}`}
                data-pin={c.pin ?? undefined}
                data-hidden={c.hidden || undefined}
                className="flex h-6 items-center gap-1 data-hidden:opacity-60"
              >
                <span className="mr-auto truncate">{c.label}</span>
                <button
                  type="button"
                  className={BUTTON}
                  data-testid={`arrange-up-${c.id}`}
                  aria-label={`Move ${c.label} up`}
                  disabled={!c.movable || i === 0}
                  onClick={() => state.move(c.id, i - 1)}
                >
                  ▲
                </button>
                <button
                  type="button"
                  className={BUTTON}
                  data-testid={`arrange-down-${c.id}`}
                  aria-label={`Move ${c.label} down`}
                  disabled={!c.movable || i === movable.length - 1}
                  onClick={() => state.move(c.id, i + 1)}
                >
                  ▼
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex gap-2 border-t border-border pt-2">
          <button
            type="button"
            className={BUTTON}
            data-testid="arrange-reverse"
            onClick={() => state.setOrder(movable.map((c) => c.id).reverse())}
          >
            Reverse
          </button>
          <button
            type="button"
            className={BUTTON}
            data-testid="arrange-reset"
            disabled={state.isDefault}
            onClick={state.reset}
          >
            Reset
          </button>
        </div>
      </div>
    </details>
  );
}

/**
 * `/column-order/:collection` (Q1-Q3): a person's own order of the table's columns. The companies
 * and the comments views turn `column_order` on; the order is kept in the browser
 * (`udc:table:order:<collection>`). `?control=ids` hands the order to the host instead
 * (`columnOrder` + `onColumnOrderChange`): nothing is stored, each new order waits in the page's
 * header, and the table changes once "Apply" passes it back.
 */
export function ColumnOrderRoute() {
  const { collection = "companies" } = useParams();
  const start = useSearchParams()[0].get("control")?.split(",");
  const [order, setOrder] = useState(start);
  const [calls, setCalls] = useState<string[][]>([]);
  const last = calls.at(-1);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="column-order-page">
      {start ? (
        <div className="flex items-center gap-3 px-6 pt-3 text-xs" data-testid="order-host">
          <span data-testid="order-calls">{calls.length}</span>
          <span data-testid="order-last">{last?.join(",") ?? ""}</span>
          <button
            type="button"
            className={BUTTON}
            data-testid="order-apply"
            disabled={!last}
            onClick={() => setOrder(last)}
          >
            Apply
          </button>
        </div>
      ) : null}
      <UdcDataView
        collection={collection}
        chrome={{ header: false }}
        toolbarStart={<ArrangeMenu />}
        {...(order
          ? {
              columnOrder: order,
              onColumnOrderChange: (ids: string[]) => setCalls((c) => [...c, ids]),
            }
          : {})}
      />
    </div>
  );
}
