import { File as FileIcon, Upload, X } from "lucide-react";
import {
  type ChangeEvent,
  type ComponentProps,
  forwardRef,
  type DragEvent as ReactDragEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { makeT, useI18nOptional } from "../../i18n/i18n.js";
import { formatBytes } from "../../lib/bytes.js";
import { cn } from "../../lib/utils.js";

/** Why a file was not taken: not in `accept`, over `maxSize`, or one too many. */
export type FileRejectReason = "type" | "size" | "count";

/** A file the zone did not take, and why. */
export interface FileRejection {
  file: File;
  reason: FileRejectReason;
}

/** `"drag-over"` while files are over the zone, then an error, a file, or nothing yet. */
export type FileDropzoneState = "idle" | "drag-over" | "has-file" | "error";

/** What the render prop of `children` gets to draw the idle content with. */
export interface FileDropzoneRenderState {
  /** Files are being dragged over the zone. */
  dragOver: boolean;
  disabled: boolean;
  multiple: boolean;
  /** At least one file is chosen. */
  hasFile: boolean;
  /** The accepted types and the largest size, worded in the locale ("Accepted: .xlsx · Max. 5 MB"); "" without either. */
  hint: string;
}

export interface FileDropzoneProps
  extends Omit<ComponentProps<"div">, "onChange" | "children" | "defaultValue"> {
  /**
   * The chosen files, held by the host: always an array, at most one file long unless
   * `multiple`.
   */
  value: readonly File[];
  /** The new list: after a pick or a drop that took something, and after a remove. */
  onChange: (files: File[]) => void;
  /** As `<input accept>`: extensions (`.xlsx,.xls`), MIME types (`text/csv`), `image/*`. Checked on a drop too. */
  accept?: string;
  /**
   * Several files; default false. Without it a new pick REPLACES the chosen file, and of
   * several dropped at once the first acceptable one is taken (the rest: `"count"`).
   */
  multiple?: boolean;
  /** The largest file taken, in bytes; a larger one is refused (`"size"`). */
  maxSize?: number;
  /** With `multiple`, how many files the list may hold; the ones past it are refused (`"count"`). */
  maxFiles?: number;
  disabled?: boolean;
  /**
   * The host's error (the server could not read the file…). It replaces the zone's own
   * message about refused files, marks the zone `data-state="error"` and the button
   * `aria-invalid`, and is tied to it by `aria-describedby`.
   */
  error?: ReactNode;
  /** The files a pick or a drop brought that were not taken, with the reason of each. */
  onReject?: (rejected: FileRejection[]) => void;
  /**
   * While mounted, a file dropped on the page OUTSIDE the zone does nothing instead of the
   * browser opening it (the zone prevents `dragover` / `drop` of file drags on the window,
   * unless something on the page already handled them). Default true; false leaves it to
   * the host.
   */
  preventDocumentDrop?: boolean;
  /** The idle content inside the button: a node, or a function of the zone's state. Default: an icon, the prompt and the hint. */
  children?: ReactNode | ((state: FileDropzoneRenderState) => ReactNode);
  /** Names the button instead of its content. */
  "aria-label"?: string;
  /** Names the button instead of its content. */
  "aria-labelledby"?: string;
  /** The host's description of the button, read before the hint and the error. */
  "aria-describedby"?: string;
}

const enT = makeT("en");

/** Whether `file` passes an `<input accept>` list (empty: anything). Extensions and MIME types compare without case. */
export function fileMatchesAccept(file: File, accept: string | undefined): boolean {
  const tokens = acceptTokens(accept).map((t) => t.toLowerCase());
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((t) =>
    t.startsWith(".")
      ? name.endsWith(t)
      : t.endsWith("/*")
        ? type.startsWith(t.slice(0, -1))
        : type === t,
  );
}

function acceptTokens(accept: string | undefined): string[] {
  return (accept ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

const sameFile = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/** A drag that carries files (not text, a link or an element of the page). */
function carriesFiles(e: { dataTransfer: DataTransfer | null }): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

/**
 * A place to drop a file on, or to click for the system's file picker. Controlled and with no
 * upload of its own: the host gets `File` objects through `onChange` and does what it wants
 * with them. A real `<input type="file">` sits behind one button (the zone's tab stop; Enter
 * and Space open the picker). A file refused by `accept`, `maxSize` or the count is not taken;
 * `onReject` hears of it and the zone says why, unless the host shows its own `error`. Each
 * chosen file is listed with its name, its size in the locale and a remove button.
 *
 * Hooks: `data-part="file-dropzone"` with `data-state="idle" | "drag-over" | "has-file" |
 * "error"`, `data-drag-over`, `data-disabled`; `file-dropzone-trigger`, `-prompt`, `-hint`,
 * `-list`, `-file`, `-name`, `-size`, `-remove`, `-error`. Tokens `--udc-file-dropzone-*`.
 */
export const FileDropzone = forwardRef<HTMLDivElement, FileDropzoneProps>(function FileDropzone(
  {
    value,
    onChange,
    accept,
    multiple = false,
    maxSize,
    maxFiles,
    disabled = false,
    error,
    onReject,
    preventDocumentDrop = true,
    children,
    className,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    onDragEnter: hostDragEnter,
    onDragOver: hostDragOver,
    onDragLeave: hostDragLeave,
    onDrop: hostDrop,
    ...props
  },
  ref,
) {
  const i18n = useI18nOptional();
  const t = i18n?.t ?? enT;
  const intlLocale = i18n?.intlLocale ?? "en-US";
  const id = useId();
  const promptId = `${id}-prompt`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const depth = useRef(0);
  const [dragOver, setDragOver] = useState(false);
  const [rejections, setRejections] = useState<FileRejection[]>([]);

  const setRoot = useCallback(
    (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // A file dropped beside the zone must not replace the page with the file.
  useEffect(() => {
    if (!preventDocumentDrop) return;
    const outside = (e: DragEvent) =>
      carriesFiles(e) &&
      !e.defaultPrevented &&
      !(e.target instanceof Node && rootRef.current?.contains(e.target));
    const onOver = (e: DragEvent) => {
      if (!outside(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
    };
    const onDrop = (e: DragEvent) => {
      if (outside(e)) e.preventDefault();
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [preventDocumentDrop]);

  const take = (incoming: File[]) => {
    if (disabled || incoming.length === 0) return;
    const rejected: FileRejection[] = [];
    const ok: File[] = [];
    for (const file of incoming) {
      if (!fileMatchesAccept(file, accept)) rejected.push({ file, reason: "type" });
      else if (maxSize != null && file.size > maxSize) rejected.push({ file, reason: "size" });
      else ok.push(file);
    }
    let next: File[] | null = null;
    if (!multiple) {
      const [first, ...rest] = ok;
      if (first) next = [first];
      for (const file of rest) rejected.push({ file, reason: "count" });
    } else {
      const fresh: File[] = [];
      for (const file of ok) {
        if (![...value, ...fresh].some((f) => sameFile(f, file))) fresh.push(file);
      }
      const room = maxFiles != null ? Math.max(0, maxFiles - value.length) : fresh.length;
      for (const file of fresh.slice(room)) rejected.push({ file, reason: "count" });
      if (room > 0 && fresh.length > 0) next = [...value, ...fresh.slice(0, room)];
    }
    setRejections(rejected);
    if (rejected.length > 0) onReject?.(rejected);
    if (next) onChange(next);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Emptied, so choosing the same file again is a change too.
    e.target.value = "";
    take(files);
  };

  // A host's own drag handlers on the zone run first; the zone's still run after them.
  const onDragEnter = (e: ReactDragEvent<HTMLDivElement>) => {
    hostDragEnter?.(e);
    if (!carriesFiles(e)) return;
    e.preventDefault();
    if (disabled) return;
    depth.current += 1;
    setDragOver(true);
  };
  const onDragOver = (e: ReactDragEvent<HTMLDivElement>) => {
    hostDragOver?.(e);
    if (!carriesFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = disabled ? "none" : "copy";
  };
  const onDragLeave = (e: ReactDragEvent<HTMLDivElement>) => {
    hostDragLeave?.(e);
    if (!carriesFiles(e) || disabled) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragOver(false);
  };
  const onDrop = (e: ReactDragEvent<HTMLDivElement>) => {
    hostDrop?.(e);
    if (!carriesFiles(e)) return;
    e.preventDefault();
    depth.current = 0;
    setDragOver(false);
    take(Array.from(e.dataTransfer.files ?? []));
  };

  const remove = (index: number) => {
    setRejections([]);
    onChange(value.filter((_, i) => i !== index));
    triggerRef.current?.focus();
  };

  const types = acceptTokens(accept).join(", ");
  const hint = [
    types && t("APP", "FILE_DROP_ACCEPTS", { types }),
    maxSize != null && t("APP", "FILE_DROP_MAX_SIZE", { size: formatBytes(maxSize, intlLocale) }),
  ]
    .filter(Boolean)
    .join(" · ");

  const hostError = error != null && error !== false && error !== "";
  const ownMessages: string[] = [];
  for (const r of rejections) {
    if (r.reason === "type")
      ownMessages.push(t("APP", "FILE_DROP_REJECT_TYPE", { name: r.file.name }));
    else if (r.reason === "size")
      ownMessages.push(
        t("APP", "FILE_DROP_REJECT_SIZE", {
          name: r.file.name,
          size: formatBytes(maxSize, intlLocale),
        }),
      );
  }
  if (rejections.some((r) => r.reason === "count"))
    ownMessages.push(t("APP", "FILE_DROP_REJECT_COUNT", { n: multiple ? (maxFiles ?? 1) : 1 }));
  const errorShown = hostError || ownMessages.length > 0;

  const hasFile = value.length > 0;
  const state: FileDropzoneState = dragOver
    ? "drag-over"
    : errorShown
      ? "error"
      : hasFile
        ? "has-file"
        : "idle";

  const custom = children !== undefined;
  const content =
    typeof children === "function"
      ? children({ dragOver, disabled, multiple, hasFile, hint })
      : (children ?? (
          <>
            <Upload aria-hidden className="udc-file-dropzone-icon" />
            <span
              id={promptId}
              data-part="file-dropzone-prompt"
              className="udc-file-dropzone-prompt"
            >
              {dragOver
                ? t("APP", "FILE_DROP_DRAG_OVER")
                : t("APP", multiple ? "FILE_DROP_PROMPT_MANY" : "FILE_DROP_PROMPT")}
            </span>
            {hint && (
              <span id={hintId} data-part="file-dropzone-hint" className="udc-file-dropzone-hint">
                {hint}
              </span>
            )}
          </>
        ));
  const describedBy =
    [ariaDescribedBy, !custom && hint ? hintId : null, errorShown ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  const labelledBy = ariaLabel ? undefined : (ariaLabelledBy ?? (custom ? undefined : promptId));

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a drop target for files; its button is the keyboard way in
    <div
      {...props}
      ref={setRoot}
      data-part="file-dropzone"
      data-state={state}
      data-drag-over={dragOver ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      className={cn("udc-file-dropzone", className)}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-invalid={errorShown || undefined}
        aria-describedby={errorShown ? errorId : undefined}
        data-part="file-dropzone-input"
        onChange={onInputChange}
      />
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={errorShown || undefined}
        data-part="file-dropzone-trigger"
        className="udc-file-dropzone-trigger"
        onClick={() => inputRef.current?.click()}
      >
        {content}
      </button>
      {hasFile && (
        <ul
          aria-label={t("APP", "FILE_DROP_LIST")}
          data-part="file-dropzone-list"
          className="udc-file-dropzone-list"
        >
          {value.map((file, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: two picks of one file are two rows
              key={`${index}:${file.name}:${file.size}:${file.lastModified}`}
              data-part="file-dropzone-file"
              className="udc-file-dropzone-file"
            >
              <FileIcon aria-hidden className="udc-file-dropzone-file-icon" />
              <span
                data-part="file-dropzone-name"
                className="udc-file-dropzone-name"
                title={file.name}
              >
                {file.name}
              </span>
              <span data-part="file-dropzone-size" className="udc-file-dropzone-size">
                {formatBytes(file.size, intlLocale)}
              </span>
              <button
                type="button"
                disabled={disabled}
                aria-label={t("APP", "FILE_DROP_REMOVE", { name: file.name })}
                data-part="file-dropzone-remove"
                className="udc-file-dropzone-remove"
                onClick={() => remove(index)}
              >
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {errorShown && (
        <p
          id={errorId}
          role="alert"
          data-part="file-dropzone-error"
          className="udc-file-dropzone-error"
        >
          {hostError ? error : ownMessages.join(" ")}
        </p>
      )}
    </div>
  );
});
