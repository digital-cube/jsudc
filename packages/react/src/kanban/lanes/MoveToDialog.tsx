import { useId, useState } from "react";
import { useI18n } from "../../i18n/i18n.js";
import { useUiKit } from "../../ui-kit/context.js";
import type { Bucket } from "../model.js";
import { cellKey, type KanbanLane } from "./model.js";

/** Where "Move to…" puts the card: a cell, at its top or its bottom. */
export interface MoveToTarget {
  bucket: string;
  lane: string;
  position: "top" | "bottom";
}

export interface MoveToRequest {
  /** The card's title, for the dialog's title. */
  title: string;
  /** The cell the action was opened from. */
  bucket: string;
  lane: string;
  /** The cells the card may not go to (`refusedCells`, as a drag is refused). */
  refused: ReadonlySet<string>;
}

/**
 * The cells "Move to…" offers, as a drag would: per bucket, the lanes whose cell is not refused
 * (the card's own cell always is open). A bucket with no open lane is not offered.
 */
export function moveToOptions(
  buckets: readonly Bucket[],
  lanes: readonly KanbanLane[],
  refused: ReadonlySet<string>,
): { bucket: Bucket; lanes: KanbanLane[] }[] {
  return buckets
    .map((bucket) => ({
      bucket,
      lanes: lanes.filter((l) => !refused.has(cellKey(bucket.id, l.key))),
    }))
    .filter((o) => o.lanes.length > 0);
}

/**
 * "Move to…" on the lanes board (TCK672TUCJ): a bucket, a lane and the top or the bottom of
 * that cell — every cell reachable without a pointer. The options are those a drag allows.
 */
export function MoveToDialog({
  request,
  buckets,
  lanes,
  onCancel,
  onConfirm,
}: {
  request: MoveToRequest | null;
  buckets: readonly Bucket[];
  lanes: readonly KanbanLane[];
  onCancel: () => void;
  onConfirm: (target: MoveToTarget) => void;
}) {
  const { Dialog, DialogContent } = useUiKit();
  const { t } = useI18n();
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && onCancel()}>
      {request ? (
        <DialogContent
          data-testid="kanban-move-to-dialog"
          className="udc:max-w-sm"
          title={t("APP", "KANBAN_MOVE_TO_TITLE", { name: request.title })}
        >
          <MoveToForm
            request={request}
            buckets={buckets}
            lanes={lanes}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function MoveToForm({
  request,
  buckets,
  lanes,
  onCancel,
  onConfirm,
}: {
  request: MoveToRequest;
  buckets: readonly Bucket[];
  lanes: readonly KanbanLane[];
  onCancel: () => void;
  onConfirm: (target: MoveToTarget) => void;
}) {
  const { Button, DialogBody, DialogFooter, NativeSelect } = useUiKit();
  const { t } = useI18n();
  const options = moveToOptions(buckets, lanes, request.refused);
  const [bucket, setBucket] = useState(request.bucket);
  const [lane, setLane] = useState(request.lane);
  const [position, setPosition] = useState<MoveToTarget["position"]>("top");
  const open = options.find((o) => o.bucket.id === bucket)?.lanes ?? [];
  // A bucket whose cell in the chosen lane is refused: its first open lane.
  const laneShown = open.some((l) => l.key === lane) ? lane : (open[0]?.key ?? lane);
  const nowhere = options.length === 0;
  const field = "udc:flex udc:flex-col udc:gap-1.5 udc:text-xs udc:font-medium";
  const id = useId();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!nowhere) onConfirm({ bucket, lane: laneShown, position });
      }}
    >
      <DialogBody>
        {nowhere ? (
          <p className="udc:text-[13px] udc:text-muted-foreground">
            {t("APP", "KANBAN_MOVE_NOWHERE")}
          </p>
        ) : (
          <div className="udc:flex udc:flex-col udc:gap-3">
            <div className={field}>
              <label htmlFor={`${id}-bucket`}>{t("APP", "KANBAN_MOVE_BUCKET")}</label>
              <NativeSelect
                id={`${id}-bucket`}
                data-testid="kanban-move-to-bucket"
                value={bucket}
                onChange={(e) => setBucket(e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.bucket.id} value={o.bucket.id}>
                    {o.bucket.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className={field}>
              <label htmlFor={`${id}-lane`}>{t("APP", "KANBAN_MOVE_LANE")}</label>
              <NativeSelect
                id={`${id}-lane`}
                data-testid="kanban-move-to-lane"
                value={laneShown}
                onChange={(e) => setLane(e.target.value)}
              >
                {open.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className={field}>
              <label htmlFor={`${id}-position`}>{t("APP", "KANBAN_MOVE_POSITION")}</label>
              <NativeSelect
                id={`${id}-position`}
                data-testid="kanban-move-to-position"
                value={position}
                onChange={(e) => setPosition(e.target.value === "bottom" ? "bottom" : "top")}
              >
                <option value="top">{t("APP", "KANBAN_MOVE_TOP")}</option>
                <option value="bottom">{t("APP", "KANBAN_MOVE_BOTTOM")}</option>
              </NativeSelect>
            </div>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          data-testid="kanban-move-to-cancel"
          onClick={onCancel}
        >
          {t("APP", "KANBAN_MOVE_CANCEL")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          data-testid="kanban-move-to-confirm"
          disabled={nowhere}
        >
          {t("APP", "KANBAN_MOVE_CONFIRM")}
        </Button>
      </DialogFooter>
    </form>
  );
}
