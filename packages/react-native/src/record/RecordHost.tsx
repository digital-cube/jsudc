// Where a renderer's rows open the record sheet and the row menu (React Native 9/19, spec
// 2026-11-30 §5.2): `UdcDataView` mounts one host around its renderer, so a table row, a card
// and (later) a map card or a calendar event reach the same sheet. The row menu is a bottom sheet:
// every row action the row's `when` allows (danger-toned when destructive, off while one runs on
// the row), "Select" or, while selecting, "Select to here" (the web's shift-click range), and
// "Details" (the record sheet) (React Native 10/19).
import type { DescribeResponse, Row } from "@jsudc/core";
import type { RowActions, RowSelection } from "@jsudc/react/headless";
import { CheckSquareIcon, ChevronsDownIcon, PanelBottomOpenIcon } from "lucide-react-native";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import type { MenuItem } from "../kit/types.js";
import { useActionIcon } from "../rows/RowActionParts.js";
import { isDestructiveAction } from "../rows/rowTap.js";
import { recordFields } from "./model.js";
import { RecordSheet, useRecordTitle } from "./RecordSheet.js";

/** What a renderer's rows open. @experimental may change until `@jsudc/react-native` ships. */
export interface RowSurface {
  /** The record sheet of `row`, focused on `field` when given. */
  openRecord: (row: Row, field?: string) => void;
  /** The row menu of `row`. */
  openMenu: (row: Row) => void;
}

const RowSurfaceContext = createContext<RowSurface | null>(null);

/**
 * The record sheet and the row menu of the host around, or `null` outside one (a renderer drawn
 * by a host on its own: tap rule 5 and the menu are then not offered).
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function useRowSurface(): RowSurface | null {
  return useContext(RowSurfaceContext);
}

/** @experimental may change until `@jsudc/react-native` ships. */
export interface RecordHostProps {
  collection: string;
  /** The live describe (`null` while it loads: nothing opens yet). */
  describe: DescribeResponse | null;
  /** The view's row actions (`RendererProps.rowActions`): the menu lists the eligible ones. */
  rowActions?: RowActions | undefined;
  /** The view's selection when it selects (`RendererProps.selection`): "Select", "Select to here". */
  selection?: RowSelection | undefined;
  children?: ReactNode;
}

/**
 * The record sheet and the row menu for the rows drawn inside it.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function RecordHost({
  collection,
  describe,
  rowActions,
  selection,
  children,
}: RecordHostProps) {
  const [record, setRecord] = useState<{ row: Row; field: string | null } | null>(null);
  const [menuRow, setMenuRow] = useState<Row | null>(null);
  const surface = useMemo<RowSurface | null>(
    () =>
      describe
        ? {
            openRecord: (row, field) => setRecord({ row, field: field ?? null }),
            openMenu: (row) => setMenuRow(row),
          }
        : null,
    [describe],
  );
  return (
    <RowSurfaceContext.Provider value={surface}>
      {children}
      {describe && record ? (
        <RecordSheet
          open
          onClose={() => setRecord(null)}
          collection={collection}
          describe={describe}
          row={record.row}
          focusField={record.field}
        />
      ) : null}
      {describe && menuRow ? (
        <RowMenu
          describe={describe}
          row={menuRow}
          rowActions={rowActions}
          selection={selection}
          onClose={() => setMenuRow(null)}
          onDetails={() => setRecord({ row: menuRow, field: null })}
        />
      ) : null}
    </RowSurfaceContext.Provider>
  );
}

function RowMenu({
  describe,
  row,
  rowActions,
  selection,
  onClose,
  onDetails,
}: {
  describe: DescribeResponse;
  row: Row;
  rowActions: RowActions | undefined;
  selection: RowSelection | undefined;
  onClose: () => void;
  onDetails: () => void;
}) {
  const { Menu } = useNativeUiKit();
  const kt = useKitT();
  const iconOf = useActionIcon();
  const fields = useMemo(() => recordFields(describe), [describe]);
  const title = useRecordTitle(describe, row, fields);
  const id = row.__meta.id;
  const running = rowActions?.runningOn(id) ?? null;
  const items: MenuItem[] = [];
  for (const def of rowActions?.eligible(row) ?? []) {
    const icon = iconOf(def);
    items.push({
      key: `action-${def.kind}`,
      label: rowActions?.label(def) ?? def.kind,
      ...(icon ? { icon } : {}),
      destructive: isDestructiveAction(def),
      disabled: running !== null,
      onPress: () => void rowActions?.run(def, row),
    });
  }
  if (selection) {
    if (selection.isEmpty) {
      items.push({
        key: "select",
        label: kt("SELECT"),
        icon: CheckSquareIcon,
        onPress: () => selection.toggle(id),
      });
    } else {
      items.push({
        key: "select-to-here",
        label: kt("SELECT_TO_HERE"),
        icon: ChevronsDownIcon,
        onPress: () => selection.toggle(id, { range: true }),
      });
    }
  }
  items.push({
    key: "details",
    label: kt("DETAILS"),
    icon: PanelBottomOpenIcon,
    onPress: onDetails,
  });
  return <Menu testID="row-menu" open onClose={onClose} title={title} items={items} />;
}
