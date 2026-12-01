// What the file preview reads and how (React Native 16/19, spec 2026-11-30 §5.5), without a
// component: the file from `GET /udc/files/blob` (`blobUrl`) through the client's `fetch` with its
// headers (`UdcClient.getRaw`), as a text, an image (a data URI of the bytes) or an SVG's markup;
// a refusal as "too large" (HTTP 413) or "unavailable" (anything else, or a failed read).

import type { UdcClient } from "@jsudc/core/client";
import { blobUrl } from "@jsudc/react/headless";

const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const SVG = /\.svg$/i;

/** What a file previews as, by its content type when the server sent one, else by its name. */
export type PreviewKind = "image" | "svg" | "text";

/** @experimental may change until `@jsudc/react-native` ships. */
export function previewKind(path: string, contentType: string | null): PreviewKind {
  const type = (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (type === "image/svg+xml" || (!type && SVG.test(path))) return "svg";
  if (type.startsWith("image/") || (!type && IMAGE.test(path))) return "image";
  return "text";
}

/** Why a file has no preview: over the server's limit (HTTP 413), or anything else. */
export type PreviewFailure = "too_large" | "unavailable";

/** A refused or failed read of a file, with the reason the sheet tells. @experimental */
export class PreviewError extends Error {
  constructor(readonly reason: PreviewFailure) {
    super(reason === "too_large" ? "PREVIEW_TOO_LARGE" : "PREVIEW_UNAVAILABLE");
  }
}

/** What the sheet draws: a text, an image as a data URI, or an SVG's markup. @experimental */
export type FilePreviewContent =
  | { kind: "text"; text: string }
  | { kind: "image"; uri: string }
  | { kind: "svg"; xml: string };

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** `bytes` as base64 (RFC 4648, padded), with no `btoa` and no binary string. @experimental */
export function bytesToBase64(bytes: Uint8Array): string {
  const out: string[] = [];
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out.push(
      B64[n >> 18] ?? "",
      B64[(n >> 12) & 63] ?? "",
      B64[(n >> 6) & 63] ?? "",
      B64[n & 63] ?? "",
    );
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = (bytes[i] ?? 0) << 16;
    out.push(B64[n >> 18] ?? "", B64[(n >> 12) & 63] ?? "", "==");
  } else if (rest === 2) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8);
    out.push(B64[n >> 18] ?? "", B64[(n >> 12) & 63] ?? "", B64[(n >> 6) & 63] ?? "", "=");
  }
  return out.join("");
}

/**
 * Read one file of `collection` for its preview, through `client` (its `fetch`, headers and
 * credentials). Throws `PreviewError`: `too_large` on HTTP 413, `unavailable` on any other
 * refusal or a failed read.
 *
 * @experimental may change until `@jsudc/react-native` ships.
 */
export async function readPreview(
  client: Pick<UdcClient, "getRaw" | "httpUrl">,
  collection: string,
  path: string,
  signal?: AbortSignal,
): Promise<FilePreviewContent> {
  let res: Response;
  try {
    res = await client.getRaw(blobUrl(client.httpUrl, collection, path), signal ? { signal } : {});
  } catch {
    throw new PreviewError("unavailable");
  }
  if (res.status === 413) throw new PreviewError("too_large");
  if (!res.ok) throw new PreviewError("unavailable");
  const type = res.headers.get("content-type");
  const kind = previewKind(path, type);
  try {
    if (kind === "image") {
      const bytes = new Uint8Array(await res.arrayBuffer());
      const mime = type?.split(";")[0]?.trim() || "image/png";
      return { kind, uri: `data:${mime};base64,${bytesToBase64(bytes)}` };
    }
    const text = await res.text();
    return kind === "svg" ? { kind, xml: text } : { kind, text };
  } catch {
    throw new PreviewError("unavailable");
  }
}
