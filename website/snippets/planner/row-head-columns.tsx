import { UdcDataView } from "@jsudc/react";
import type { PlannerRowSpec } from "@jsudc/react/planner";
import type { CSSProperties } from "react";

// One grid for the names in the corner and for every row's head: that is what lines them up.
const columns: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "64px minmax(120px, 1fr) 128px 64px 40px",
  columnGap: 8,
  alignItems: "center",
  width: "100%",
  minWidth: 460, // narrower heads scroll sideways up to this width
};

const sites: (PlannerRowSpec & { cells: string[] })[] = [
  {
    value: "s1",
    label: "Hotel Moskva",
    cells: ["Beograd", "Hotel Moskva", "Terazije 20", "4", "RC"],
  },
  { value: "s2", label: "Tvrđava", cells: ["Niš", "Tvrđava", "Đuke Dinić 1", "2", "—"] },
];

export function Sites({ openFilter }: { openFilter: () => void }) {
  return (
    <UdcDataView
      collection="work_orders"
      planner={{
        rows: sites,
        rowHeadScroll: true,
        cornerToday: false,
        renderCorner: () => (
          <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            <button type="button" onClick={openFilter} style={{ alignSelf: "flex-start" }}>
              Filter
            </button>
            <div className="udc-planner-corner-names" style={columns}>
              {["Town", "Client", "Location", "Devices", "RC"].map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
          </div>
        ),
        renderRowHead: (row) => (
          <span style={columns}>
            {sites
              .find((s) => s.value === row.value)
              ?.cells.map((cell, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the columns are fixed
                <span key={i}>{cell}</span>
              ))}
          </span>
        ),
      }}
    />
  );
}
