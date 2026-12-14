import { ChevronsLeftRight, ChevronsRightLeft } from "lucide-react";
import type { ReactNode, SyntheticEvent } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";

const stop = (e: SyntheticEvent) => e.stopPropagation();

/**
 * A fold button of the kanban (a column's on either board; the lanes board's lane chevron and
 * "every lane"): `aria-expanded` says what it controls is open. `reveal`: shown on its host's
 * hover or focus where the device hovers (`udc-lanes-reveal-host`; always while folded), always
 * on touch.
 */
export function FoldButton({
  folded,
  label,
  testId,
  icon,
  reveal = false,
  onToggle,
}: {
  folded: boolean;
  label: string;
  testId: string;
  icon: ReactNode;
  reveal?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      data-folded={folded || undefined}
      aria-expanded={!folded}
      aria-label={label}
      title={label}
      // A column head is dragged by its whole surface: its button starts no drag.
      onPointerDown={stop}
      onKeyDown={stop}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        "udc:inline-flex udc:size-6 udc:shrink-0 udc:items-center udc:justify-center udc:rounded-sm udc:text-muted-foreground udc:outline-none udc:transition-colors udc:hover:bg-hover udc:hover:text-foreground udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
        reveal && "udc-lanes-reveal",
      )}
    >
      {icon}
    </button>
  );
}

/** A column's fold button (`kanban-column-fold`), in its head on either board. */
export function ColumnFoldButton({
  name,
  folded,
  onToggle,
}: {
  /** The column's name, in the button's label. */
  name: string;
  folded: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  return (
    <FoldButton
      folded={folded}
      testId="kanban-column-fold"
      label={t("APP", folded ? "KANBAN_UNFOLD" : "KANBAN_FOLD", { name })}
      icon={
        folded ? (
          <ChevronsLeftRight className="udc:size-4" />
        ) : (
          <ChevronsRightLeft className="udc:size-4" />
        )
      }
      reveal
      onToggle={onToggle}
    />
  );
}
