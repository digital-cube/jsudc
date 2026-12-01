// Folders of a folder-shaped collection (React Native 16/19, spec 2026-11-30 §5.5): the open folder
// is headless' (`splitFolder`, `joinFolder`, `folderCrumbs`): a `path eq <folder>` condition of the
// filter tree in the `f` parameter, as on the web, so search and chips apply inside it. A browser
// keeps `f` in the URL across a reload; a phone's screen opens without it after a restart. So the
// folder a user opened is also remembered per collection (as the chart window is), and a screen
// whose state names no folder opens the remembered one; going back to the root forgets it.
import {
  decodeFilterParam,
  encodeFilterParam,
  getUdcStorage,
  joinFolder,
  PARAM,
  splitFolder,
  type UrlStateAdapter,
} from "@jsudc/react/headless";

/** Where the open folder of `collection` is remembered. @experimental */
export function folderStorageKey(collection: string): string {
  return `udc-folder:${collection}`;
}

function readStored(key: string): string {
  try {
    return getUdcStorage().get(key) ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string): void {
  try {
    getUdcStorage().set(key, value);
  } catch {
    // Not remembered; the screen's own state still holds it.
  }
}

/** The open folder `params` name (`""`: the root) when `field` is the folder field. */
export function folderOfParams(params: URLSearchParams, field: string): string {
  return splitFolder(decodeFilterParam(params.get(PARAM.filter)), field).folder ?? "";
}

/** A holder of the view's folder field (`folder_options.path_field`), `null` until it is known. */
export interface FolderFieldRef {
  current: string | null;
}

/**
 * `inner` that remembers the open folder under `key`. `field` holds the view's `path_field` once
 * its describe is known (`null` before, and for a view without folders: `inner` as it is). A
 * state that names no folder reads the remembered one into `f`; a write remembers the folder it
 * names, and one at the root forgets it.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export function rememberFolder(
  inner: UrlStateAdapter,
  key: string,
  field: FolderFieldRef,
): UrlStateAdapter {
  const read = (): URLSearchParams => {
    const params = inner.get();
    const f = field.current;
    if (!f) return params;
    const { folder, rest } = splitFolder(decodeFilterParam(params.get(PARAM.filter)), f);
    if (folder) return params;
    const stored = readStored(key);
    if (!stored) return params;
    const raw = encodeFilterParam(joinFolder(rest, f, stored));
    if (raw) params.set(PARAM.filter, raw);
    return params;
  };
  return {
    get: read,
    set(next, opts) {
      const f = field.current;
      if (f) {
        const now = folderOfParams(next, f);
        if (now !== readStored(key)) writeStored(key, now);
      }
      inner.set(next, opts);
    },
    subscribe: (listener) => inner.subscribe(listener),
  };
}
