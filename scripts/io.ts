/** Shared I/O for the fetchers: atomic file writes and requests that can't hang. */
import { renameSync, writeFileSync } from "node:fs";

/** Write to a temp file, then rename: a crash can't leave a half-written file. */
export function writeFileAtomic(path: string, text: string): void {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

export const REQUEST_TIMEOUT_MS = 60_000;

/** fetch() with a hard timeout; callers' retry loops handle the error. */
export function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}
