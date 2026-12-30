import type { Row } from "@jsudc/core";
import { createMemoryUrlStateAdapter, UdcDataView } from "@jsudc/react";
import { type PlannerHandle, UdcPlannerLink, usePlannerDraggable } from "@jsudc/react/planner";
import { useRef, useState } from "react";

/** What is dragged: whatever your server action needs. Not a row of `work_orders`. */
type Visits = { ids: string[]; name: string };
const visit = (row: Row): Visits => ({ ids: [row.__meta.id], name: String(row.site_name) });

declare function createWorkOrders(ids: string[], team: string | null, day: string): Promise<void>;

/** A source of your own: any element of the page. */
function VisitChip({ visits }: { visits: Visits }) {
  const source = usePlannerDraggable({
    payload: visits,
    to: "work_orders",
    preview: () => <div className="carried">{visits.name}</div>,
  });
  return <span {...source.props}>{visits.name}</span>;
}

export function PlanningPage({ bySite }: { bySite: Map<string, Visits> }) {
  const orders = useRef<PlannerHandle>(null);
  const [visitsState] = useState(() => createMemoryUrlStateAdapter());
  return (
    <UdcPlannerLink>
      {[...bySite.values()].map((v) => (
        <VisitChip key={v.name} visits={v} />
      ))}
      {/* The RECEIVER: a drop creates work orders; both planners are then listed again. */}
      <UdcDataView
        collection="work_orders"
        height="content"
        planner={{
          unplaced: false,
          handle: orders,
          canDropOutside: (_payload, { rowValue }) => rowValue !== null,
          onOutsideDrop: (payload, { rowValue, day }) =>
            createWorkOrders((payload as Visits).ids, rowValue, day),
        }}
      />
      {/* The SOURCE: a visit's mark, or a whole site by its name. */}
      <UdcDataView
        collection="service_visits"
        urlState={visitsState}
        height="content"
        planner={{
          unplaced: false,
          dragPayload: visit,
          rowDragPayload: (row) => bySite.get(String(row.value)),
          renderDragPayload: (payload) => <div className="carried">{(payload as Visits).name}</div>,
          // The same from the keyboard: M on a site's name, or a visit's menu.
          onPayloadMenu: (payload) =>
            orders.current?.openDropTo(payload, { title: (payload as Visits).name }),
        }}
      />
    </UdcPlannerLink>
  );
}
