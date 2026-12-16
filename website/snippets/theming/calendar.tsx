import type { DateRange } from "@jsudc/react";
import { Button, Calendar, Popover, PopoverContent, PopoverTrigger } from "@jsudc/react/ui";
import { useState } from "react";

export function WarrantyChip() {
  // #region calendar
  const [range, setRange] = useState<DateRange | null>(null);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Warranty until</Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3">
        {/* … the chip's list of values … */}
        <Calendar
          mode="range" // the first click calls onChange({ from, to: null }), the second the whole range
          months={1}
          weekStartsOn={1}
          value={range}
          onChange={setRange}
          min="2020-01-01"
          footer={
            <Button variant="ghost" size="sm" onClick={() => setRange(null)}>
              Clear
            </Button>
          }
        />
      </PopoverContent>
    </Popover>
  );
  // #endregion calendar
}
