import { UdcDataView } from "@jsudc/react";
import type { PlannerHandle, PlannerView } from "@jsudc/react/planner";
import { Button, Segmented } from "@jsudc/react/ui";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

// The page's own toolbar over a planner whose built-in one is off: the controls through the
// planner's handle; from onViewChange the preset, the label (the week in sight, or the Day's) and
// whether "Today" would change anything.
export function WorkOrdersPlanner() {
  const plannerRef = useRef<PlannerHandle>(null);
  const [view, setView] = useState<PlannerView | null>(null);
  return (
    <>
      <div className="flex items-center gap-2">
        {view && view.presets.length > 1 ? (
          <Segmented<PlannerView["preset"]>
            aria-label="Planner view"
            value={view.preset}
            onChange={(p) => plannerRef.current?.setPreset(p)}
            options={view.presets.map((p) => ({
              value: p,
              label: p === "day" ? "Day" : "Weeks",
            }))}
          />
        ) : null}
        <Button
          size="sm"
          disabled={view?.navLocked || view?.atToday}
          onClick={() => plannerRef.current?.today()}
        >
          Today
        </Button>
        <Button size="icon-sm" aria-label="Back" onClick={() => plannerRef.current?.step(-1)}>
          <ChevronLeft />
        </Button>
        <Button size="icon-sm" aria-label="On" onClick={() => plannerRef.current?.step(1)}>
          <ChevronRight />
        </Button>
        <span>{view?.label ?? (view?.visible ? `Week ${view.visible.week}` : "")}</span>
      </div>
      <UdcDataView
        collection="work_orders"
        chrome={{ frame: false }}
        planner={{ toolbar: false, handle: plannerRef, onViewChange: setView }}
      />
    </>
  );
}
