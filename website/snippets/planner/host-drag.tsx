import type { FilterNode, Row } from "@jsudc/core";
import {
  type CellProps,
  createCellRegistry,
  createMemoryUrlStateAdapter,
  UdcDataView,
} from "@jsudc/react";
import {
  type PlannerHandle,
  usePlannerDraggable,
  usePlannerDropTarget,
} from "@jsudc/react/planner";
import { createContext, useContext, useRef, useState } from "react";

const TECHNICIANS = ["Ana", "Marko", "Vesna"];
const UNASSIGNED: FilterNode = { field: "technicians", op: "not_in", value: TECHNICIANS };
const MoveTo = createContext<(row: Row) => void>(() => {});

// A SOURCE: the cell of the column with `render: planner_source` in the view. The `row` is the
// one `list` returned, its id and version included.
function SourceCell({ row, collection }: CellProps) {
  const openMoveTo = useContext(MoveTo);
  const source = usePlannerDraggable({
    collection,
    row,
    preview: () => <div className="carried">{String(row.customer_name)}</div>,
  });
  return (
    <>
      <span
        {...source.props}
        style={{ ...source.props.style, opacity: source.dragging ? 0.45 : 1 }}
      >
        {String(row.customer_name)}
      </span>
      <button type="button" onClick={() => openMoveTo(row)}>
        Move to…
      </button>
    </>
  );
}
const cells = createCellRegistry({ name: "planner_source", component: SourceCell });

// A TARGET: a bar dropped anywhere on the table is taken off its technicians.
function Unassigned({ readOnly }: { readOnly: boolean }) {
  const [urlState] = useState(() => createMemoryUrlStateAdapter({ tab: "table" }));
  const target = usePlannerDropTarget({ collection: "work_orders", disabled: readOnly });
  return (
    <div {...target.props} className={target.allowed ? "drop-here" : undefined}>
      <UdcDataView
        collection="work_orders"
        filter={UNASSIGNED}
        urlState={urlState}
        chrome="embedded"
        height="content"
        cells={cells}
      />
    </div>
  );
}

export function PlanningPage({ readOnly = false }: { readOnly?: boolean }) {
  const planner = useRef<PlannerHandle>(null);
  return (
    <MoveTo value={(row) => planner.current?.openMoveTo(row)}>
      <UdcDataView
        collection="work_orders"
        height="content"
        planner={{
          rows: TECHNICIANS.map((name) => ({ value: name, label: name })),
          unplaced: false, // the table below is the list of unassigned work
          moveToUnplaced: { label: "Unassigned" },
          handle: planner,
        }}
      />
      <Unassigned readOnly={readOnly} />
    </MoveTo>
  );
}
