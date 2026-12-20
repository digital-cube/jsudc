import { DatePicker } from "@jsudc/react/ui";
import { Calendar } from "lucide-react";
import { useState } from "react";

export function DueDate() {
  const [due, setDue] = useState<string | null>(null);
  return (
    // #region date-picker-icon
    <DatePicker value={due} onChange={setDue} icon={<Calendar />} />
    // #endregion date-picker-icon
  );
}
