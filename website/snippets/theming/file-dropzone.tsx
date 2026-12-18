import { FileDropzone } from "@jsudc/react/ui";
import { useState } from "react";

// The parts import's file: the host keeps the files and shows the server's error.
export function PartsFile({ serverError }: { serverError?: string }) {
  const [files, setFiles] = useState<readonly File[]>([]);
  return (
    // #region dropzone
    <FileDropzone
      value={files}
      onChange={setFiles}
      accept=".xlsx,.xls"
      maxSize={5 * 1024 * 1024}
      error={serverError}
      onReject={(rejected) => console.info(rejected.map((r) => r.reason))}
    />
    // #endregion dropzone
  );
}
