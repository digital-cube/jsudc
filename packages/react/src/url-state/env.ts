/**
 * Is there an address bar to keep the URL state in (`window.location` and `history`)? Not on
 * React Native (a `window` without `location`), in a worker or in a server render.
 */
export function hasWindowLocation(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.location === "object" &&
    window.location !== null &&
    typeof window.history === "object" &&
    window.history !== null
  );
}
