// The filter builder's text mode: the same draft as one line of text (`formatFilterText`),
// read back with `parseFilterText`; under it, what may come next at the caret and, while the
// text does not read, where and why.

import {
  type FilterTextError,
  type FilterTextField,
  type FilterTextResult,
  filterTextSuggestions,
} from "@jsudc/core";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n/i18n.js";
import { cn } from "../lib/utils.js";

type T = ReturnType<typeof useI18n>["t"];

/** A parse error in the reader's language: the message, and what was found where one was expected. */
export function filterTextMessage(t: T, e: FilterTextError): string {
  const msg = t("APP", `FT_${e.code}`, e.params);
  return e.code.startsWith("expected_") && e.params.found !== undefined
    ? `${msg}${t("APP", "FT_FOUND", { found: e.params.found })}`
    : msg;
}

const code =
  "udc:rounded-sm udc:bg-muted udc:px-1.5 udc:py-px udc:font-mono udc:text-[11.5px] udc:text-foreground";

export function FilterTextMode({
  text,
  onText,
  result,
  fields,
  onApply,
}: {
  text: string;
  onText: (text: string) => void;
  result: FilterTextResult;
  fields: readonly FilterTextField[];
  /** Ctrl/⌘+Enter: apply what the text reads as. */
  onApply: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(text.length);
  const pendingCaret = useRef<number | null>(null);
  const sugg = useMemo(
    () => filterTextSuggestions(text, Math.min(caret, text.length), fields),
    [text, caret, fields],
  );

  useLayoutEffect(() => {
    const at = pendingCaret.current;
    if (at === null || !ref.current) return;
    pendingCaret.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(at, at);
  });

  const take = (item: string) => {
    const at = Math.min(caret, text.length);
    const tail = item === '""' || item.endsWith("(") ? "" : " ";
    const next = text.slice(0, sugg.from) + item + tail + text.slice(at);
    const pos = sugg.from + item.length + tail.length - (item === '""' ? 1 : 0);
    pendingCaret.current = pos;
    setCaret(pos);
    onText(next);
  };

  const track = () => {
    const el = ref.current;
    if (el) setCaret(el.selectionStart);
  };

  const err = result.ok ? null : result.error;
  return (
    <div className="udc:flex udc:flex-col udc:gap-2">
      <textarea
        ref={ref}
        data-testid="fb-text"
        aria-label={t("APP", "FILTER_TEXT_LABEL")}
        aria-invalid={err ? true : undefined}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        value={text}
        placeholder='subject contains "invoice" and (from ~ bank or not is_read)'
        onChange={(e) => {
          onText(e.target.value);
          setCaret(e.target.selectionStart);
        }}
        onKeyUp={track}
        onClick={track}
        onSelect={track}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && sugg.items[0] !== undefined) {
            e.preventDefault();
            take(sugg.items[0]);
          } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (!err) onApply();
          }
        }}
        className={cn(
          "udc:m-0 udc:block udc:min-h-24 udc:w-full udc:max-w-none udc:resize-y udc:rounded-lg udc:border udc:border-input udc:bg-surface udc:px-3 udc:py-2.5 udc:font-mono udc:text-[13px] udc:leading-relaxed udc:text-foreground udc:outline-none",
          "udc:focus-visible:border-ring udc:focus-visible:ring-3 udc:focus-visible:ring-ring/20",
          err && "udc:border-sem-danger",
        )}
      />
      <div
        data-testid="fb-sugg"
        className="udc:flex udc:min-h-6 udc:flex-wrap udc:items-center udc:gap-1 udc:text-xs udc:text-muted-foreground"
      >
        {sugg.items.length ? (
          <>
            <span>{t("APP", "FILTER_NEXT")}</span>
            {sugg.items.slice(0, 16).map((x, i) => (
              <button
                key={x}
                type="button"
                data-testid={`fb-sugg-${i}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => take(x)}
                className={cn(
                  "udc:m-0 udc:inline-flex udc:h-6 udc:w-auto udc:max-w-none udc:items-center udc:justify-self-auto udc:rounded-md udc:border udc:border-border udc:bg-surface udc:px-2 udc:py-0 udc:font-mono udc:text-xs udc:text-foreground udc:hover:bg-hover",
                  "udc:focus-visible:outline-none udc:focus-visible:ring-2 udc:focus-visible:ring-ring",
                  i === 0 && "udc:border-primary/50",
                )}
              >
                {x}
              </button>
            ))}
            <span>
              <kbd className="udc:rounded-sm udc:border udc:border-border-strong udc:px-1 udc:font-mono udc:text-[10.5px]">
                Tab
              </kbd>{" "}
              {t("APP", "FILTER_TAB_TAKES")}
            </span>
          </>
        ) : null}
      </div>
      {err ? (
        <div
          data-testid="fb-text-error"
          role="alert"
          className="udc:text-[12.5px] udc:text-sem-danger"
        >
          {filterTextMessage(t, err)}{" "}
          <span className="udc:opacity-80">
            · {t("APP", "FILTER_POSITION", { n: err.pos + 1 })}
          </span>
          <span className="udc:mt-1 udc:block udc:font-mono udc:text-xs udc:leading-relaxed udc:break-words udc:whitespace-pre-wrap udc:text-muted-foreground">
            {err.pos >= text.length ? (
              <>
                {text}
                <mark className="udc:rounded-sm udc:border-b-2 udc:border-sem-danger udc:bg-sem-danger-bg udc:px-px udc:text-sem-danger">
                  {" "}
                </mark>
              </>
            ) : (
              <>
                {text.slice(0, err.pos)}
                <mark className="udc:rounded-sm udc:border-b-2 udc:border-sem-danger udc:bg-sem-danger-bg udc:px-px udc:text-sem-danger">
                  {text.slice(err.pos, Math.max(err.end, err.pos + 1))}
                </mark>
                {text.slice(Math.max(err.end, err.pos + 1))}
              </>
            )}
          </span>
        </div>
      ) : null}
      <div className="udc:text-xs udc:leading-loose udc:text-muted-foreground">
        {["and", "or", "not", "( )"].map((w) => (
          <span key={w}>
            <code className={code}>{w}</code>{" "}
          </span>
        ))}
        ·{" "}
        {[
          "=",
          "!=",
          ">",
          ">=",
          "<",
          "<=",
          "contains",
          "~",
          "starts with",
          "ends with",
          "between a and b",
          "in (a, b)",
          "is empty",
        ].map((w) => (
          <span key={w}>
            <code className={code}>{w}</code>{" "}
          </span>
        ))}
        <br />
        {t("APP", "FILTER_TEXT_HELP")}
      </div>
    </div>
  );
}
