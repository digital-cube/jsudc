// "Move to…" on the planner (J8c), as on the lanes board (`kanban/lanes/MoveToDialog.tsx`): a
// row (a person, or the unplaced column) and the days — every move a pointer makes, without
// one. It goes through the drop's own path: `canDrop` is asked for the chosen place (a refused
// one cannot be confirmed), then `beforeChange` with `via: "move-to"`.
import { useId, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import {
  addDays,
  type CivilDay,
  dayKey,
  daysBetween,
  formatDay,
  parseDayKey,
} from "../time/zoned.js";
import { useUiKit } from "../ui-kit/context.js";
import type { PlannerDropTarget } from "./host.js";
import type { PlannerLooseItem, PlannerPanel, PlannerRow } from "./model.js";

/** The unplaced column's value in the row select. */
export const MOVE_TO_UNPLACED = "\u0000unplaced";

export interface PlannerMoveToRequest {
  item: PlannerLooseItem;
  /** The row it was opened from (the no-value row for a card of the unplaced column). */
  from: PlannerRow;
  title: string;
  /** The host's element that had the focus (`handle.openMoveTo`): it has it back on closing. */
  opener?: HTMLElement | null | undefined;
}

/** What "Move to…" chose: a row (`null`: the unplaced column) and the days. */
export interface PlannerMoveToChoice {
  to: PlannerRow | null;
  first: CivilDay | null;
  last: CivilDay | null;
}

export interface PlannerMoveToDialogProps {
  request: PlannerMoveToRequest | null;
  /** The grid's rows, in their panels (a group's label heads its rows). */
  panels: readonly PlannerPanel[];
  /**
   * The entry that takes every row value off: the unplaced column's label when there is one, else
   * the host's `moveToUnplaced`; `null`: not offered.
   */
  unplacedLabel: string | null;
  /** The item has an end field (its last day can be chosen). */
  hasEnd: boolean;
  /** The day an item with no day is offered (the Day's day, else today). */
  defaultDay: CivilDay;
  /**
   * The days of a Day range: the first day is chosen among them (the item's own first day, when
   * it is outside them, stays on offer).
   */
  days?: readonly CivilDay[] | undefined;
  canDrop: (target: PlannerDropTarget) => boolean;
  onCancel: () => void;
  onConfirm: (choice: PlannerMoveToChoice) => void;
  /** The dialog gives the focus back: `preventDefault()` to put it elsewhere. */
  onCloseAutoFocus?: (e: { preventDefault(): void }) => void;
}

export function PlannerMoveToDialog(props: PlannerMoveToDialogProps) {
  const { Dialog, DialogContent } = useUiKit();
  const { t } = useI18n();
  const { request } = props;
  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && props.onCancel()}>
      {request ? (
        <DialogContent
          data-testid="planner-move-to-dialog"
          className="udc:max-w-sm"
          title={t("APP", "PLANNER_MOVE_TO_TITLE", { name: request.title })}
          onCloseAutoFocus={props.onCloseAutoFocus}
        >
          <MoveToForm {...props} request={request} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function MoveToForm({
  request,
  panels,
  unplacedLabel,
  hasEnd,
  defaultDay,
  days: rangeDays,
  canDrop,
  onCancel,
  onConfirm,
}: PlannerMoveToDialogProps & { request: PlannerMoveToRequest }) {
  const { Button, DialogBody, DialogFooter, NativeSelect, DatePicker } = useUiKit();
  const { t, intlLocale } = useI18n();
  const id = useId();
  const { item, from } = request;
  const rows = panels.flatMap((p) => p.rows);
  // An item with no row value starts on the grid's no-value row where that is drawn, else on the
  // unplaced entry; with neither offered, on no row: the person chooses one before confirming.
  const listed = rows.some((r) => r.key === from.key);
  const startRow =
    listed || from.value !== null ? from.key : unplacedLabel !== null ? MOVE_TO_UNPLACED : "";
  const [rowKey, setRowKey] = useState(startRow);
  const [first, setFirst] = useState<CivilDay>(item.first ?? defaultDay);
  const [last, setLast] = useState<CivilDay>(item.last ?? item.first ?? defaultDay);
  const toUnplaced = rowKey === MOVE_TO_UNPLACED;
  const to = toUnplaced ? null : (rows.find((r) => r.key === rowKey) ?? null);
  const unchosen = !toUnplaced && to === null;
  // To the column, an item keeps its days (as a drop there does); an undated one has none.
  const days = toUnplaced
    ? { first: item.first, last: item.last }
    : { first, last: daysBetween(first, last) >= 0 ? last : first };
  const moved =
    (toUnplaced ? from.value !== null : rowKey !== from.key) ||
    !same(days.first, item.first) ||
    !same(days.last, item.last);
  const allowed =
    moved &&
    canDrop({
      rowValue: to?.value ?? null,
      day: days.first ? dayKey(days.first) : "",
      ...(toUnplaced ? { unplaced: true } : {}),
    });
  const refused = moved && !unchosen && !allowed;
  const pickFirst = (v: string | null) => {
    const d = parseDayKey(v);
    if (!d) return;
    // A new first day keeps the length (a move), as a drag of the bar's body.
    setLast(addDays(last, daysBetween(first, d)));
    setFirst(d);
  };
  const field = "udc:flex udc:flex-col udc:gap-1.5 udc:text-xs udc:font-medium";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (unchosen) return;
        if (!moved) onCancel();
        else if (allowed) onConfirm({ to, first: days.first, last: days.last });
      }}
    >
      <DialogBody>
        <div className="udc:flex udc:flex-col udc:gap-3">
          <div className={field}>
            <label htmlFor={`${id}-row`}>{t("APP", "PLANNER_MOVE_ROW")}</label>
            <NativeSelect
              id={`${id}-row`}
              data-testid="planner-move-to-row"
              value={rowKey}
              onChange={(e) => setRowKey(e.target.value)}
            >
              {unchosen ? (
                <option value={rowKey} disabled>
                  {from.label}
                </option>
              ) : null}
              {unplacedLabel !== null ? (
                <option value={MOVE_TO_UNPLACED}>{unplacedLabel}</option>
              ) : null}
              {panels.map((p) =>
                p.group ? (
                  <optgroup key={p.group.key} label={p.group.label}>
                    {p.rows.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  p.rows.map((r) => (
                    <option key={r.key === "" ? "\u0000none" : r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))
                ),
              )}
            </NativeSelect>
          </div>
          <div className={field}>
            <label htmlFor={`${id}-first`}>
              {t("APP", hasEnd ? "PLANNER_MOVE_FROM" : "PLANNER_MOVE_DAY")}
            </label>
            {rangeDays && rangeDays.length > 1 ? (
              // A Day range: its days (and the item's own first day, when outside them).
              <NativeSelect
                id={`${id}-first`}
                data-testid="planner-move-to-first"
                value={toUnplaced ? (item.first ? dayKey(item.first) : "") : dayKey(first)}
                disabled={toUnplaced}
                onChange={(e) => pickFirst(e.target.value)}
              >
                {dayOptions(rangeDays, toUnplaced ? item.first : first).map((d) => (
                  <option key={dayKey(d)} value={dayKey(d)}>
                    {formatDay(d, intlLocale, { weekday: "short", day: "numeric", month: "short" })}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              <DatePicker
                id={`${id}-first`}
                data-testid="planner-move-to-first"
                value={toUnplaced ? (item.first ? dayKey(item.first) : null) : dayKey(first)}
                disabled={toUnplaced}
                onChange={pickFirst}
              />
            )}
          </div>
          {hasEnd ? (
            <div className={field}>
              <label htmlFor={`${id}-last`}>{t("APP", "PLANNER_MOVE_UNTIL")}</label>
              <DatePicker
                id={`${id}-last`}
                data-testid="planner-move-to-last"
                value={
                  toUnplaced ? (item.last ? dayKey(item.last) : null) : dayKey(days.last ?? first)
                }
                min={dayKey(first)}
                disabled={toUnplaced}
                onChange={(v) => {
                  const d = parseDayKey(v);
                  if (d) setLast(daysBetween(first, d) >= 0 ? d : first);
                }}
              />
            </div>
          ) : null}
          {refused ? (
            <p
              className="udc:text-[13px] udc:text-sem-danger"
              role="alert"
              data-testid="planner-move-to-refused"
            >
              {t("APP", "PLANNER_MOVE_REFUSED")}
            </p>
          ) : null}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          data-testid="planner-move-to-cancel"
          onClick={onCancel}
        >
          {t("APP", "PLANNER_MOVE_CANCEL")}
        </Button>
        <Button
          type="submit"
          variant="primary"
          data-testid="planner-move-to-confirm"
          disabled={refused || unchosen}
        >
          {t("APP", "PLANNER_MOVE_CONFIRM")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A range's days to choose from, with `current` (when outside them) in its place by date. */
function dayOptions(days: readonly CivilDay[], current: CivilDay | null): CivilDay[] {
  if (!current || days.some((d) => daysBetween(d, current) === 0)) return [...days];
  return [...days, current].sort((a, b) => daysBetween(b, a));
}

const same = (a: CivilDay | null, b: CivilDay | null) =>
  a === null || b === null ? a === b : daysBetween(a, b) === 0;
