import { UdcDataView } from "@jsudc/react";
import { useState } from "react";

const people = [
  { value: "ana", label: "Ana" },
  { value: "mila", label: "Mila" },
  { value: "vesna", label: "Vesna" },
];

// The page's "Show free people" check box: off, only the people with an order in the weeks the
// planner has loaded get a row (more appear as the strip loads more weeks).
export function Schedule() {
  const [showFree, setShowFree] = useState(false);
  const planner = {
    rows: people,
    hideEmptyRows: !showFree,
  };
  return (
    <>
      <label>
        <input type="checkbox" checked={showFree} onChange={(e) => setShowFree(e.target.checked)} />
        Show free people
      </label>
      <UdcDataView collection="work_orders" planner={planner} />
    </>
  );
}
