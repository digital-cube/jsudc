// The search field (spec 2026-11-30 §5.1): the text goes to the view 300 ms after the last
// keystroke, as on the web (`debounceMs`: the host's `searchDebounceMs`, the view's
// `search.debounce_ms`; `0` sends every keystroke at once); a change from outside (Clear
// filters, another tab) replaces it.
import { useEffect, useRef, useState } from "react";
import { useNativeUiKit } from "../kit/context.js";

/** The web's debounce of the search box, ms. */
export const SEARCH_DEBOUNCE_MS = 300;

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  debounceMs = SEARCH_DEBOUNCE_MS,
}: {
  value: string;
  onChange: (q: string) => void;
  placeholder: string;
  label: string;
  debounceMs?: number | undefined;
}) {
  const { TextField } = useNativeUiKit();
  const [text, setText] = useState(value);
  // What the view last had from this field: an outside change differs from it.
  const sent = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      if (timer.current) clearTimeout(timer.current);
      setText(value);
    }
  }, [value]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const push = (q: string, now: boolean) => {
    setText(q);
    if (timer.current) clearTimeout(timer.current);
    const send = () => {
      sent.current = q;
      onChangeRef.current(q);
    };
    if (now || debounceMs <= 0) send();
    else timer.current = setTimeout(send, debounceMs);
  };

  return (
    <TextField
      testID="search-input"
      search
      clearable
      value={text}
      // The clear button empties at once; typing waits for the pause.
      onChangeText={(q) => push(q, q === "")}
      onSubmitEditing={() => push(text, true)}
      placeholder={placeholder}
      accessibilityLabel={label}
    />
  );
}
