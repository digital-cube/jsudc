import { UdcDataView } from "@jsudc/react";
import { Button } from "@jsudc/react/ui";
import { useState } from "react";

declare function printLabels(ids: readonly string[]): void;

// The page holds the selected ids and acts on them from its own header; no bulk bar.
export function Devices() {
  const [ids, setIds] = useState<readonly string[]>([]);
  return (
    <>
      <header>
        <Button disabled={ids.length === 0} onClick={() => printLabels(ids)}>
          Generate QR labels ({ids.length})
        </Button>
      </header>
      <UdcDataView
        collection="devices"
        selectable
        selection={ids}
        onSelectionChange={setIds}
        chrome={{ bulkBar: false }}
        selectVisibility="hover"
        selectionLabels={{ all: "Select every device shown", row: (d) => `Select ${d.name}` }}
      />
    </>
  );
}
