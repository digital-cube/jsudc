// A size in bytes as people read it. The table's and the chart's `bytes` format and the kit's
// FileDropzone (M14) share it; a module of its own so the dropzone does not pull the table's
// formatting in.

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** A size in bytes as people read it: `512 B`, `1.5 KB`, `12 MB` (powers of 1024). */
export function formatBytes(v: unknown, intlLocale: string): string {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return String(v);
  let unit = 0;
  let size = n;
  while (size >= 1024 && unit < BYTE_UNITS.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || size >= 100 ? 0 : 1;
  const text = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: digits }).format(size);
  return `${text} ${BYTE_UNITS[unit]}`;
}
