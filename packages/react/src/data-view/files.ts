// Where a file of a filesystem collection is read from (React Native 2/19).

/** The URL of one file of a filesystem collection (`GET /udc/files/blob`). @experimental */
export function blobUrl(httpUrl: string, collection: string, path: string): string {
  const q = new URLSearchParams({ collection, path });
  return `${httpUrl}/udc/files/blob?${q}`;
}
