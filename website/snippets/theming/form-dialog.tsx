import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  Input,
  Label,
} from "@jsudc/react/ui";
import { type FormEvent, useState } from "react";

declare function save(e: FormEvent<HTMLFormElement>): void;

// A host's "New user" form, composed of the kit's parts; `.crm-dialog` holds the design's tokens.
export function NewUser({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [invite, setInvite] = useState(true);
  return (
    // #region form-dialog
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="New user"
        description="They get an email with a link."
        className="crm-dialog"
        overlayClassName="crm-dialog"
      >
        <form onSubmit={save} className="flex min-h-0 flex-col">
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name" required>
                Name
              </Label>
              <Input id="name" name="name" required />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="invite"
                checked={invite}
                onCheckedChange={(v) => setInvite(v === true)}
              />
              <Label htmlFor="invite">Send an invitation email</Label>
            </div>
          </DialogBody>
          {/* Under 640 px the buttons stack, the primary on top. */}
          <DialogFooter stack="narrow">
            <DialogClose asChild>
              <Button size="lg">Cancel</Button>
            </DialogClose>
            <Button size="lg" variant="primary" type="submit">
              Create user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
    // #endregion form-dialog
  );
}
