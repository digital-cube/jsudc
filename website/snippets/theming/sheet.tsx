import {
  Button,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@jsudc/react/ui";
import { useState } from "react";

declare function order(): void;

// The part panel of a spare-parts list, opened by state from a row.
export function PartPanel() {
  const [partId, setPartId] = useState<string | null>(null);
  return (
    // #region sheet
    <Sheet open={partId != null} onOpenChange={(open) => !open && setPartId(null)}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Brake pad, front axle</SheetTitle>
          <SheetDescription>Part 4711 · bin A-03-2</SheetDescription>
        </SheetHeader>
        <SheetBody>…</SheetBody>
        <SheetFooter>
          <SheetClose asChild>
            <Button>Cancel</Button>
          </SheetClose>
          <Button variant="primary" onClick={order}>
            Order
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
    // #endregion sheet
  );
}
