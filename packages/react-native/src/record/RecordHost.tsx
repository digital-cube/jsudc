// Where a renderer's rows open the record sheet and the row menu (React Native 9/19, spec
// 2026-11-30 §5.2): `UdcDataView` mounts one host around its renderer, so a table row, a card
// and (later) a map card or a calendar event reach the same sheet. The row menu is a bottom sheet
// with "Details" (the record sheet) as its only entry for now; the row actions join it with
// React Native 10/19.
import type { DescribeResponse, Row } from "@jsudc/core";
import { PanelBottomOpenIcon } from "lucide-react-native";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { useKitT } from "../i18n/useKitT.js";
import { useNativeUiKit } from "../kit/context.js";
import type { MenuItem } from "../kit/types.js";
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
  children?: ReactNode;
}

/**
 * The record sheet and the row menu for the rows drawn inside it.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function RecordHost({ collection, describe, children }: RecordHostProps) {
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
  onClose,
  onDetails,
}: {
  describe: DescribeResponse;
  row: Row;
  onClose: () => void;
  onDetails: () => void;
}) {
  const { Menu } = useNativeUiKit();
  const kt = useKitT();
  const fields = useMemo(() => recordFields(describe), [describe]);
  const title = useRecordTitle(describe, row, fields);
  const items: MenuItem[] = [
    { key: "details", label: kt("DETAILS"), icon: PanelBottomOpenIcon, onPress: onDetails },
  ];
  return <Menu testID="row-menu" open onClose={onClose} title={title} items={items} />;
}
