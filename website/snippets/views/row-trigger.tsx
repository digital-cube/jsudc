import { type CellProps, createCellRegistry } from "@jsudc/react";

/** The token and a copy button of the cell's own: it copies, and the row is not opened. */
function CopyTokenCell({ value }: CellProps) {
  const text = String(value ?? "");
  const copy = () => void navigator.clipboard.writeText(text);
  return (
    <span>
      {text}{" "}
      {/* biome-ignore lint/a11y/useSemanticElements: a trigger that is not a <button> is what data-row-activate is for */}
      <span
        role="button"
        tabIndex={0}
        // A click on it or inside it, Enter / Space while it has the focus: not the row's.
        data-row-activate="false"
        aria-label={`Copy ${text}`}
        onClick={copy}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            copy();
          }
        }}
      >
        ⧉
      </span>
    </span>
  );
}

export const cells = createCellRegistry({ name: "copy_token", component: CopyTokenCell });
