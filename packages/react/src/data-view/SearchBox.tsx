import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";
import { useUiKit } from "../ui-kit/context.js";
import {
  SEARCH_ICON,
  SEARCH_INPUT,
  SEARCH_INPUT_END,
  SEARCH_INPUT_END_CLEAR,
  SEARCH_WRAPPER,
} from "./toolbarTokens.js";

/** The search box's default wait after the last keystroke (`SEARCH_DEBOUNCE_DEFAULT_MS` of core). */
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * The search input; reports the text upwards `debounceMs` (300 by default) after the last
 * keystroke, `0`: on every keystroke at once. `label` is the input's accessible name (the
 * collection's `SEARCH_LABEL`, else `APP.SEARCH`).
 */
export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
  debounceMs = SEARCH_DEBOUNCE_MS,
}: {
  value: string;
  onChange: (q: string) => void;
  placeholder: string;
  label?: string | undefined;
  debounceMs?: number | undefined;
}) {
  const { Input } = useUiKit();
  const { t } = useI18n();
  const [text, setText] = useState(value);
  const emitted = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // The URL changed from elsewhere (clear filters, a pasted link): follow it.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === emitted.current) return;
    const timer = setTimeout(() => {
      emitted.current = text;
      onChange(text);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [text, onChange, debounceMs]);

  const type = (next: string) => {
    setText(next);
    // No wait (J3): each keystroke goes up at once, in the same event, not a tick later.
    if (debounceMs <= 0) {
      emitted.current = next;
      onChange(next);
    }
  };

  const clear = () => {
    setText("");
    emitted.current = "";
    onChange("");
    inputRef.current?.focus();
  };

  return (
    // The toolbar tokens (J2, toolbarTokens.ts) are read here, around and on the kit's `Input`,
    // so a host's kit follows them too. `flex`: the wrapper is exactly the input's box, which
    // its shadow is drawn around.
    // `data-part="toolbar-search"` is a stable hook (J2): the stylesheet's utilities sit in
    // `@layer utilities`, so a host's plain rule on it (`flex-basis: 100%`, a `width`) wins.
    <div
      data-part="toolbar-search"
      className={cn("udc-search udc:relative udc:flex udc:shrink-0", SEARCH_WRAPPER)}
    >
      <Search
        data-part="toolbar-search-icon"
        className={cn(
          "udc:pointer-events-none udc:absolute udc:top-1/2 udc:-translate-y-1/2 udc:text-muted-foreground",
          SEARCH_ICON,
        )}
      />
      <Input
        ref={inputRef}
        type="search"
        data-testid="search-input"
        aria-label={label ?? t("APP", "SEARCH")}
        value={text}
        placeholder={placeholder}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && text) {
            e.preventDefault();
            clear();
          }
        }}
        // `p-0` replaces the kit's `--udc-field-padding` (O4): `--udc-search-inset` at the
        // start, `--udc-search-inset-end` at the end (P11; 32 px unset, and never less than the
        // clear button's 32 px while it shows), none above and below.
        className={cn(
          "udc:p-0 udc:[&::-webkit-search-cancel-button]:hidden",
          SEARCH_INPUT,
          text ? SEARCH_INPUT_END_CLEAR : SEARCH_INPUT_END,
        )}
      />
      {text ? (
        <button
          type="button"
          onClick={clear}
          aria-label={t("APP", "SEARCH_CLEAR")}
          className="udc:absolute udc:top-1/2 udc:right-1.5 udc:grid udc:size-5 udc:-translate-y-1/2 udc:place-items-center udc:rounded-sm udc:text-muted-foreground udc:hover:bg-hover udc:hover:text-foreground"
        >
          <X className="udc:size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
