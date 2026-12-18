import { Progress, Stepper } from "@jsudc/react/ui";
import { useState } from "react";

// The import of parts from Excel: the host holds the step and the rows done.
export function PartsImport({ rowsDone, rowsTotal }: { rowsDone: number; rowsTotal: number }) {
  const [step, setStep] = useState("file");
  return (
    // #region stepper
    <>
      <Stepper
        steps={[
          { id: "file", label: "Choose the file" },
          { id: "columns", label: "Match the columns" },
          { id: "check", label: "Check and import" },
        ]}
        current={step}
        onStepSelect={setStep}
        aria-label="Import of parts"
      />
      <Progress value={rowsDone} max={rowsTotal} aria-label="Import" />
    </>
    // #endregion stepper
  );
}
