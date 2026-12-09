export class DownloadError extends Error {
  constructor(
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}
export class SourceChanged extends DownloadError {
  constructor(
    message: string,
    readonly forceSingle = false,
  ) {
    super(message);
    this.name = 'SourceChanged';
  }
}
export function explain(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return 'Local staging storage is full. Remove saved local copies or free disk space, then resume.';
  if (error instanceof TypeError)
    return 'Network request failed. Check the URL, host permission, connection, and redirects. Paste the final direct URL. Cookie-assisted requests remain subject to browser policy; original auth headers and POST bodies are not replayed.';
  return error instanceof Error ? error.message : 'Download failed unexpectedly.';
}
export function canRetry(error: unknown): boolean {
  return error instanceof DownloadError ? error.retryable : error instanceof TypeError;
}
