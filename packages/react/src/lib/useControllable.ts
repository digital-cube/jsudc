import { useCallback, useState } from "react";

/**
 * A value a component keeps itself unless its owner passes it (`value` not `undefined`): the
 * setter updates the own copy only when uncontrolled, and tells `onChange` either way.
 */
export function useControllable<T>(
  value: T | undefined,
  initial: T,
  onChange: ((next: T) => void) | undefined,
): [T, (next: T) => void] {
  const [own, setOwn] = useState(initial);
  const controlled = value !== undefined;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setOwn(next);
      onChange?.(next);
    },
    [controlled, onChange],
  );
  return [controlled ? value : own, set];
}
