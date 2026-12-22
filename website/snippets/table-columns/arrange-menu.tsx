import { UdcDataView, useUdcTableColumns } from "@jsudc/react";

/** A menu of the host's own: each unpinned column, moved one place up or down. */
function ArrangeColumns() {
  const table = useUdcTableColumns();
  if (!table?.orderEnabled) return null;
  const movable = table.columns.filter((c) => c.movable);
  return (
    <details>
      <summary>Arrange columns</summary>
      {movable.map((c, i) => (
        <div key={c.id}>
          {c.label}
          <button type="button" disabled={i === 0} onClick={() => table.move(c.id, i - 1)}>
            Up
          </button>
          <button
            type="button"
            disabled={i === movable.length - 1}
            onClick={() => table.move(c.id, i + 1)}
          >
            Down
          </button>
        </div>
      ))}
      <button type="button" disabled={table.isDefault} onClick={table.reset}>
        Reset
      </button>
    </details>
  );
}

export const Companies = () => (
  <UdcDataView collection="companies" toolbarEnd={<ArrangeColumns />} />
);
