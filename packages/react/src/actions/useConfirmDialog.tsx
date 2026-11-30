// The web's `confirm` for the action executor (React Native 2/19): a promise answered by the
// kit's dialog, the declarative dialog state bridged to `(request) => Promise<boolean>`.
import { type ReactNode, useCallback, useState } from "react";
import { useUiKit } from "../ui-kit/context.js";
import type { ActionConfirm, ActionConfirmRequest } from "./executor.js";

interface Asking {
  request: ActionConfirmRequest;
  resolve: (ok: boolean) => void;
}

/** The dialog's test ids, by the request's scope. */
const TEST_ID = { bulk: "bulk-confirm", row: "row-action-confirm" } as const;

/** `confirm` for `useActionExecutor`, and the dialog to mount that answers it. */
export function useConfirmDialog(): { confirm: ActionConfirm; dialog: ReactNode } {
  const { Button, Dialog, DialogContent, DialogBody, DialogFooter } = useUiKit();
  const [asking, setAsking] = useState<Asking | null>(null);
  const confirm = useCallback<ActionConfirm>(
    (request) => new Promise<boolean>((resolve) => setAsking({ request, resolve })),
    [],
  );
  const answer = (ok: boolean) => {
    if (!asking) return;
    setAsking(null);
    asking.resolve(ok);
  };
  const r = asking?.request;
  const testId = r ? TEST_ID[r.scope] : undefined;
  const dialog = (
    <Dialog open={asking !== null} onOpenChange={(open) => !open && answer(false)}>
      {r ? (
        <DialogContent role="alertdialog" data-testid={testId} title={r.title}>
          <DialogBody className="udc:text-[13px] udc:text-muted-foreground">{r.body}</DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => answer(false)}>
              {r.cancelLabel}
            </Button>
            <Button
              variant={r.destructive ? "danger" : "primary"}
              data-testid={`${testId}-ok`}
              onClick={() => answer(true)}
            >
              {r.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
  return { confirm, dialog };
}
