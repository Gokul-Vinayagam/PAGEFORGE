export const CHUNK_BYTES = 64 * 1024;
export const MAX_NETWORK_CHUNK = 1024 * 1024;
export const SMALL_FILE_LIMIT = 32 * 1024 * 1024;
export const MAX_CONNECTIONS = 16;
export const MAX_JOBS = 200;

export interface SourceInfo {
  size: number | null;
  ranges: boolean;
  etag: string | null;
  lastModified: string | null;
  validator: string | null;
}
export interface Segment {
  index: number;
  start: number;
  end: number | null;
  received: number;
  retries: number;
}
export type JobStatus =
  'probing' | 'downloading' | 'verifying' | 'paused' | 'completed' | 'failed' | 'cancelled';
export interface RequestOptions {
  filename?: string;
  sessionOnly?: boolean;
  useCookies?: boolean;
  expectedSize?: number;
  expectedMime?: string;
  urlMissing?: boolean;
  retryable?: boolean;
}
export interface DownloadJob extends RequestOptions {
  id: string;
  url: string;
  filename: string;
  connections: number;
  checksum: boolean;
  expectedSha256: string | null;
  sha256: string | null;
  source: SourceInfo | null;
  segments: Segment[];
  status: JobStatus;
  message: string;
  createdAt: number;
  updatedAt: number;
}
export interface AddDownload extends RequestOptions {
  url: string;
  connections: number;
  checksum: boolean;
  expectedSha256: string | null;
}
export interface EngineLimits {
  bytesPerSecond: number;
  perHost: number;
}
export interface JobView extends DownloadJob {
  received: number;
  speed: number;
  eta: number | null;
}
export interface EngineSnapshot {
  jobs: JobView[];
  limits: EngineLimits;
  metrics: { activeConnections: number; peakConnections: number; maxChunkBytes: number };
}
export interface JobStore {
  list(): Promise<DownloadJob[]>;
  put(job: DownloadJob): Promise<void>;
  delete(id: string): Promise<void>;
  getLimits(): Promise<EngineLimits>;
  setLimits(limits: EngineLimits): Promise<void>;
}
/** Implementations must write at the supplied offset and must never buffer a complete file. */
export interface FileSink {
  size(): Promise<number>;
  write(data: Uint8Array, offset: number): Promise<void>;
  read(data: Uint8Array, offset: number): Promise<number>;
  truncate(size: number): Promise<void>;
  flush(): Promise<void>;
  close(): Promise<void>;
}
export interface FileStore {
  open(id: string): Promise<FileSink>;
  remove(id: string): Promise<void>;
}
export function receivedBytes(job: DownloadJob): number {
  return job.segments.reduce((sum, segment) => sum + segment.received, 0);
}
