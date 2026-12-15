import { type CellProps, createCellRegistry, useI18n } from "@jsudc/react";
import { useState } from "react";

/**
 * `render: unread_dot` (backend/collections/mail_messages/view.yaml): the
 * `seen` flag drawn as the mailbox draws it, a dot for an unread message and
 * nothing for a read one. A cell of the example's own, registered by name
 * like a renderer; the table and the cards resolve it before the built-in
 * kinds.
 */
export function UnreadDotCell({ value, surface }: CellProps) {
  const { t } = useI18n();
  const unread = value === false;
  return (
    <span
      data-testid="unread-dot"
      data-unread={unread ? "true" : "false"}
      className="inline-flex w-full items-center justify-center"
      title={unread ? t("MAIL", "UNREAD") : undefined}
    >
      {unread ? (
        <span
          role="img"
          aria-label={t("MAIL", "UNREAD")}
          className={
            surface === "card"
              ? "size-2 rounded-full bg-primary"
              : "size-2.5 rounded-full bg-primary shadow-[0_0_0_3px_color-mix(in_oklch,var(--primary)_18%,transparent)]"
          }
        />
      ) : null}
    </span>
  );
}

/**
 * `render: copy_token` (backend/collections/boards/view.yaml, J10): the board's colour token and
 * a copy trigger of the cell's own. The trigger is marked `data-row-activate="false"`, so a
 * click on it, or Enter / Space while it has the focus, copies the token and neither
 * activates the row nor follows the view's `row_link` (boards → tickets); a click on the
 * token's text still opens the board's tickets.
 */
export function CopyTokenCell({ value }: CellProps) {
  const [copied, setCopied] = useState(false);
  const text = value == null ? "" : String(value);
  const copy = () => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
  };
  return (
    <span className="inline-flex items-center gap-1.5" data-testid="copy-token">
      <span data-testid="copy-token-text">{text}</span>
      {/* biome-ignore lint/a11y/useSemanticElements: a trigger that is not a <button> is what data-row-activate is for */}
      <span
        role="button"
        tabIndex={0}
        data-row-activate="false"
        data-testid="copy-token-trigger"
        data-copied={copied ? "true" : undefined}
        aria-label={`Copy ${text}`}
        title={copied ? "Copied" : "Copy"}
        className="rounded px-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={copy}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            copy();
          }
        }}
      >
        {copied ? "✓" : "⧉"}
      </span>
    </span>
  );
}

/** Every cell the example registers, handed to `UdcProvider cells` (src/App.tsx). */
export const EXAMPLE_CELLS = createCellRegistry(
  { name: "unread_dot", component: UnreadDotCell },
  { name: "copy_token", component: CopyTokenCell },
);
