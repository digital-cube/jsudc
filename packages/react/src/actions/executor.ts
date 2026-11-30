// The action executor (React Native 2/19, @experimental): what runs a bulk action on a
// selection or a row action on one row — the host's handler for its `kind`, else `delete`, a
// `set` patch or the server action the def names, by ids or by filter with `except_ids` — and
// tells the reader through callbacks the platform injects: `confirm` asks before a built-in
// path whose def says `confirm`, `notify` reports the outcome. The web's `BulkBar` and
// `useRowActionRunner` call it with the kit's dialog and toast; a native host with its own.
import {
  type ActionDef,
  actionConfirms,
  type Capabilities,
  type FilterNode,
  isUdcError,
  type MutateManyResponse,
  type Row,
} from "@jsudc/core";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { humanize } from "../lib/storage.js";
import type { Translate } from "../lib/translate.js";
import type { RowSelection } from "../rows/useRowSelection.js";
import { busyMessage } from "../udc/busyMessage.js";
import { useUdcClient } from "../udc/client.js";
import { callAction, useUdcMutate, useUdcMutateMany } from "../udc/hooks.js";
import { udcKeys } from "../udc/keys.js";
import {
  type BulkActionHandlers,
  type BulkActionPlan,
  planBulkAction,
  selectionTarget,
  useBulkActionHandlers,
} from "./bulk.js";
import {
  DEFAULT_ROW_ACTIONS_MAX,
  eligibleRowActions,
  type RowActions,
  type RowActionsDisplay,
  splitRowActions,
} from "./row.js";

/**
 * `t` that answers `null` where there is no translation (`useI18n().tMaybe` on the web).
 * @experimental
 */
export type TranslateMaybe = (
  section: string,
  term: string,
  vars?: Record<string, string | number>,
) => string | null;

/**
 * What the executor asks before it runs a built-in path whose def says `confirm`: the words of
 * the question, ready to show. `destructive` is the built-in delete.
 * @experimental
 */
export interface ActionConfirmRequest {
  /** A bulk action on the selection, or a row action on one row. */
  scope: "bulk" | "row";
  def: ActionDef;
  /** The action's words (`label(def)`). */
  label: string;
  destructive: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
}

/**
 * Shows a request and answers whether to go on. The web bridges its dialog state to it.
 * @experimental
 */
export type ActionConfirm = (request: ActionConfirmRequest) => Promise<boolean>;

/**
 * An outcome to show: the web's toast takes it as it is.
 * @experimental
 */
export interface ActionNotice {
  variant: "success" | "warning" | "danger";
  title: string;
  description?: string;
}

/** @experimental */
export type ActionNotify = (notice: ActionNotice) => void;

/** @experimental */
export interface UseActionExecutorOptions {
  collection: string;
  /** The collection's i18n section (`TBL_<COLLECTION>`). */
  section: string;
  t: Translate;
  tMaybe: TranslateMaybe;
  /** The locale counts are written in (`useI18n().intlLocale` on the web). */
  intlLocale: string;
  /** The view's own handlers (`UdcDataView actions`), before the provider's. */
  handlers?: BulkActionHandlers | undefined;
  /** Whether a row action goes through `mutate_many` (`capabilities.mutate_many`). */
  capabilities?: Pick<Capabilities, "mutate_many"> | undefined;
  confirm: ActionConfirm;
  notify: ActionNotify;
}

/**
 * What runs now: the action's `kind`, and the row it runs on (`null` for a bulk action).
 * @experimental
 */
export interface ActionRunning {
  kind: string;
  rowId: string | null;
}

/** @experimental */
export interface ActionExecutor {
  /** The words for an action: the collection's term, the `ACTIONS` term, the def's `label`. */
  label: (def: ActionDef) => string;
  /**
   * Run `def` on the selection: by ids, or "all that match" by `filter` with `except_ids`.
   * Reports through `notify` and settles the selection (failed rows stay selected).
   */
  runBulk: (
    def: ActionDef,
    selection: RowSelection,
    filter: FilterNode | undefined,
  ) => Promise<void>;
  /** Run `def` on one row; a deleted row leaves `selection`. The promise does not reject. */
  runRow: (def: ActionDef, row: Row, selection?: RowSelection | undefined) => Promise<void>;
  running: ActionRunning | null;
}

const NOOP = () => {};

/**
 * One executor for the bulk bar or the row actions of a view.
 * @experimental
 */
export function useActionExecutor(opts: UseActionExecutorOptions): ActionExecutor {
  const { collection, section, t, tMaybe } = opts;
  const provided = useBulkActionHandlers();
  const client = useUdcClient();
  const qc = useQueryClient();
  const mutate = useUdcMutate(collection);
  const mutateMany = useUdcMutateMany(collection);
  const [running, setRunning] = useState<ActionRunning | null>(null);

  // The latest values, for the stable runners a renderer may keep.
  const latest = useRef({ opts, provided, client, qc, mutate, mutateMany });
  latest.current = { opts, provided, client, qc, mutate, mutateMany };

  const label = useCallback(
    (def: ActionDef) =>
      tMaybe(section, `ACTION_${def.kind.toUpperCase()}`) ??
      tMaybe("ACTIONS", def.kind) ??
      def.label ??
      (def.kind === "delete" ? t("APP", "BULK_DELETE") : humanize(def.kind)),
    [t, tMaybe, section],
  );

  const runBulk = useCallback(
    async (def: ActionDef, selection: RowSelection, filter: FilterNode | undefined) => {
      const { opts: o, provided: fallback } = latest.current;
      const { t, notify } = o;
      const fmt = (n: number) => new Intl.NumberFormat(o.intlLocale).format(n);
      const plan = planBulkAction(def, o.handlers, fallback);
      const name = label(def);
      // A host's handler asks its own questions; the built-in paths ask per `confirm`.
      if (plan.via !== "host" && actionConfirms(def)) {
        const n = selection.count;
        const title =
          typeof def.confirm === "string"
            ? def.confirm
            : plan.via === "delete"
              ? n === null
                ? t("APP", "BULK_CONFIRM_DELETE_MATCHING")
                : t("APP", "BULK_CONFIRM_DELETE_COUNT", { count: fmt(n) })
              : n === null
                ? t("APP", "BULK_CONFIRM_ACTION_MATCHING", { action: name })
                : t("APP", "BULK_CONFIRM_ACTION_COUNT", { action: name, count: fmt(n) });
        const ok = await o.confirm(confirmRequest("bulk", def, plan, name, title, t));
        if (!ok) return;
      }
      const { client: c, qc: q, mutateMany: many } = latest.current;

      /** Report a `mutate_many`-shaped answer and settle the selection. */
      const report = (res: Partial<MutateManyResponse>) => {
        const failed = Array.isArray(res.failed) ? res.failed : [];
        const updated = typeof res.updated === "number" ? res.updated : null;
        const done =
          updated === null
            ? t("APP", "BULK_DONE", { action: name })
            : def.kind === "delete"
              ? t("APP", "BULK_DELETED_COUNT", { count: fmt(updated) })
              : t("APP", "BULK_DONE_COUNT", { action: name, count: fmt(updated) });
        if (failed.length > 0) {
          notify({
            variant: "warning",
            title: t("APP", "BULK_FAILED_COUNT", { count: fmt(failed.length) }),
            description: done,
          });
          // The rows that did not change stay selected, to retry or look at.
          if (selection.mode === "ids") {
            const chosen = new Set(selection.ids);
            selection.setIds(failed.map((f) => f.id).filter((id) => chosen.has(id)));
          } else selection.clear();
          return;
        }
        notify({ variant: "success", title: done });
        selection.clear();
      };

      const target = selectionTarget(selection, filter);
      setRunning({ kind: def.kind, rowId: null });
      try {
        if (plan.via === "host") {
          await plan.handler({
            kind: def.kind,
            def,
            collection,
            ...("ids" in target
              ? { ids: target.ids }
              : { filter: target.filter, exceptIds: target.except_ids ?? [] }),
            rows: [...selection.rows],
            clearSelection: selection.clear,
          });
        } else if (plan.via === "delete") {
          report(await many.mutateAsync({ op: "delete", ...target }));
        } else if (plan.via === "set") {
          report(await many.mutateAsync({ op: "update", row: plan.patch, ...target }));
        } else {
          try {
            const answer = await callAction(c, plan.action, { collection, ...target });
            report(
              typeof answer === "object" && answer !== null
                ? (answer as Partial<MutateManyResponse>)
                : {},
            );
          } finally {
            await invalidate(q, collection);
          }
        }
      } catch (err) {
        notify(failure(name, err, plan, t));
      } finally {
        setRunning(null);
      }
    },
    [collection, label],
  );

  const runRow = useCallback(
    async (def: ActionDef, row: Row, selection?: RowSelection | undefined) => {
      const { opts: o, provided: fallback } = latest.current;
      const { t, notify } = o;
      const plan = planBulkAction(def, o.handlers, fallback);
      const name = label(def);
      if (plan.via !== "host" && actionConfirms(def)) {
        const title =
          typeof def.confirm === "string"
            ? def.confirm
            : plan.via === "delete"
              ? t("APP", "ROW_CONFIRM_DELETE")
              : t("APP", "ROW_CONFIRM_ACTION", { action: name });
        const ok = await o.confirm(confirmRequest("row", def, plan, name, title, t));
        if (!ok) return;
      }
      const { client: c, qc: q, mutate: one, mutateMany: many } = latest.current;
      const id = row.__meta.id;
      const viaMany = latest.current.opts.capabilities?.mutate_many === true;

      /** A `mutate_many`-shaped answer naming the row as failed is an error too. */
      const settle = (res: unknown) => {
        const failed = (res as Partial<MutateManyResponse> | null)?.failed;
        const first = Array.isArray(failed) ? failed[0] : undefined;
        if (!first) return true;
        notify({
          variant: "danger",
          title: t("APP", "BULK_FAILED", { action: name }),
          description: first.message ?? first.code,
        });
        return false;
      };

      setRunning({ kind: def.kind, rowId: id });
      try {
        if (plan.via === "host") {
          await plan.handler({
            kind: def.kind,
            def,
            collection,
            ids: [id],
            rows: [row],
            row,
            clearSelection: selection?.clear ?? NOOP,
          });
        } else if (plan.via === "delete") {
          let ok = true;
          if (viaMany) ok = settle(await many.mutateAsync({ op: "delete", ids: [id] }));
          else await one.mutateAsync({ op: "delete", id });
          // A deleted row leaves the selection.
          if (ok && selection?.mode === "ids" && selection.ids.includes(id)) {
            selection.setIds(selection.ids.filter((x) => x !== id));
          }
        } else if (plan.via === "set") {
          if (viaMany) {
            settle(await many.mutateAsync({ op: "update", ids: [id], row: plan.patch }));
          } else {
            await one.mutateAsync({ op: "update", id, row: plan.patch });
          }
        } else {
          try {
            settle(await callAction(c, plan.action, { collection, ids: [id] }));
          } finally {
            await invalidate(q, collection);
          }
        }
      } catch (err) {
        notify(failure(name, err, plan, t));
      } finally {
        setRunning(null);
      }
    },
    [collection, label],
  );

  return { label, runBulk, runRow, running };
}

function confirmRequest(
  scope: "bulk" | "row",
  def: ActionDef,
  plan: BulkActionPlan,
  label: string,
  title: string,
  t: Translate,
): ActionConfirmRequest {
  const destructive = plan.via === "delete";
  return {
    scope,
    def,
    label,
    destructive,
    title,
    body: destructive ? t("APP", "BULK_CONFIRM_DELETE_BODY") : label,
    confirmLabel: destructive ? t("APP", "BULK_DELETE") : t("APP", "BULK_CONFIRM"),
    cancelLabel: t("APP", "CANCEL"),
  };
}

/** A failed run in words: `busy` as a warning to retry, an unsupported op, else the error. */
function failure(name: string, err: unknown, plan: BulkActionPlan, t: Translate): ActionNotice {
  const busy = busyMessage(err, t);
  if (busy) return busy;
  if (isUdcError(err) && err.code === "unsupported_op") {
    return {
      variant: "danger",
      title: t("APP", "BULK_UNSUPPORTED", { action: name }),
      description: plan.via === "server" ? `udc.${plan.action}` : err.message,
    };
  }
  return {
    variant: "danger",
    title: t("APP", "BULK_FAILED", { action: name }),
    description: err instanceof Error ? err.message : String(err),
  };
}

function invalidate(qc: ReturnType<typeof useQueryClient>, collection: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: udcKeys.lists(collection) }),
    qc.invalidateQueries({ queryKey: udcKeys.lookups(collection) }),
  ]);
}

/**
 * Does a row action draw as an icon button, given the platform's answer for a name: a known
 * `icon`, else the bin of the kind `delete`. What `splitRowActions` is given as `hasIcon`.
 * @experimental
 */
export function rowActionHasIconBy(def: ActionDef, hasIcon: (name: string) => boolean): boolean {
  return (def.icon ? hasIcon(def.icon) : false) || def.kind === "delete";
}

/** @experimental */
export interface UseRowActionsOptions extends Omit<UseActionExecutorOptions, "capabilities"> {
  /** What the view declares (`rowActionDefs(view)`); empty: no row actions. */
  defs: readonly ActionDef[];
  display: RowActionsDisplay;
  /** The most buttons of the `hover` bar (`rowActionsMax(view)`); default 4. */
  max?: number | undefined;
  capabilities: Pick<Capabilities, "mutate" | "mutate_many"> | undefined;
  /** The view's selection, when it selects: a deleted row leaves it, a handler may clear it. */
  selection?: RowSelection | undefined;
  /**
   * Whether the platform draws an icon of this name (the host's registry, then its own). Keep it
   * stable (a memo): the row actions change with it.
   */
  hasIcon: (name: string) => boolean;
}

/**
 * The `RowActions` a data view hands its renderer (`undefined` when the view declares none),
 * run by the executor.
 * @experimental
 */
export function useRowActions(opts: UseRowActionsOptions): RowActions | undefined {
  const { defs, display, max = DEFAULT_ROW_ACTIONS_MAX, hasIcon, selection } = opts;
  const executor = useActionExecutor(opts);
  const { label, runRow, running } = executor;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const run = useCallback(
    (def: ActionDef, row: Row) => runRow(def, row, selectionRef.current),
    [runRow],
  );
  return useMemo<RowActions | undefined>(
    () =>
      defs.length === 0
        ? undefined
        : {
            display,
            defs,
            eligible: (row: Row) => eligibleRowActions(defs, row),
            split: (row: Row) =>
              splitRowActions(eligibleRowActions(defs, row), {
                hasIcon: (def) => rowActionHasIconBy(def, hasIcon),
                max,
              }),
            label,
            run,
            runningOn: (rowId: string) => (running?.rowId === rowId ? running.kind : null),
          },
    [defs, display, max, hasIcon, label, run, running],
  );
}
