import { parseDashMpd } from './dash';
import { parseHlsMasterOrMedia, parseHlsMediaPlaylist } from './hls';
import { MAX_MEDIA_SEGMENTS, MAX_REMUX_BYTES } from './types';
import type { AudioTrack, MediaTrack, ParsedManifest, StreamSegment, StreamVariant } from './types';
import type { RemuxWorkerRequest, RemuxWorkerResponse } from './remux-worker';

export interface RemuxProgress {
  phase: 'fetching' | 'remuxing';
  completed: number;
  total: number;
  bytes: number;
}

export interface RemuxOutput {
  data: Uint8Array;
  mime: string;
  filename: string;
  logs: string[];
}

export interface RemuxOptions {
  audioGroupId?: string;
  signal?: AbortSignal;
  concurrency?: number;
  maxBytes?: number;
  maxSegments?: number;
  coreUrl?: string;
  wasmUrl?: string;
  onProgress?: (progress: RemuxProgress) => void;
}

function assertHttpUrl(raw: string): URL {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new Error('Only HTTP and HTTPS media manifest URLs are supported.');
  return parsed;
}

async function fetchText(
  url: string,
  signal?: AbortSignal,
): Promise<{ text: string; finalUrl: string }> {
  const res = await fetch(url, { credentials: 'same-origin', ...(signal ? { signal } : {}) });
  if (!res.ok) throw new Error(`Manifest fetch failed (${res.status} ${res.statusText}).`);
  const text = await res.text();
  if (!text.trim()) throw new Error('Manifest response was empty.');
  return { text, finalUrl: res.url || url };
}

export async function inspectRemoteManifest(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<ParsedManifest> {
  const url = assertHttpUrl(rawUrl).href;
  const { text, finalUrl } = await fetchText(url, signal);
  const trimmed = text.trimStart();
  const isDash =
    trimmed.startsWith('<') || finalUrl.toLowerCase().includes('.mpd') || trimmed.includes('<MPD');
  const manifest = isDash ? parseDashMpd(text, finalUrl) : parseHlsMasterOrMedia(text, finalUrl);
  if (manifest.encrypted)
    throw new Error(
      manifest.encryptionReason ?? 'Encrypted/DRM media manifests are refused by PageForge.',
    );
  return manifest;
}

export async function resolveVariantTrack(
  variant: StreamVariant,
  signal?: AbortSignal,
): Promise<MediaTrack> {
  if (variant.track) return variant.track;
  const { text, finalUrl } = await fetchText(variant.url, signal);
  const media = parseHlsMediaPlaylist(text, finalUrl);
  if (media.encrypted)
    throw new Error(
      media.encryptionReason ?? 'Encrypted HLS variant playlist is refused by PageForge.',
    );
  return media.track;
}

export async function resolveAudioTrack(
  track: AudioTrack,
  signal?: AbortSignal,
): Promise<MediaTrack> {
  if (track.track) return track.track;
  const { text, finalUrl } = await fetchText(track.url, signal);
  const media = parseHlsMediaPlaylist(text, finalUrl);
  if (media.encrypted)
    throw new Error(media.encryptionReason ?? 'Encrypted audio playlist is refused by PageForge.');
  return media.track;
}

async function fetchBufferBounded(
  seg: StreamSegment | { url: string; byteRange?: { offset: number; length: number } },
  remainingBytes: number,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const headers: Record<string, string> = {};
  if (seg.byteRange) {
    const end = seg.byteRange.offset + seg.byteRange.length - 1;
    headers.Range = `bytes=${seg.byteRange.offset}-${end}`;
  }
  const res = await fetch(seg.url, {
    credentials: 'same-origin',
    headers,
    ...(signal ? { signal } : {}),
  });
  if (!res.ok) throw new Error(`Segment download failed (${res.status}) for ${seg.url}.`);
  const lenHeader = res.headers.get('content-length');
  if (lenHeader && Number(lenHeader) > remainingBytes)
    throw new Error('Media stream exceeds the 256 MiB local remux memory limit.');
  const buf = await res.arrayBuffer();
  if (buf.byteLength > remainingBytes)
    throw new Error('Media stream exceeds the 256 MiB local remux memory limit.');
  return buf;
}

export async function fetchTrackSegments(
  track: MediaTrack,
  opts: {
    maxBytes: number;
    maxSegments: number;
    concurrency: number;
    alreadyBytes?: number;
    signal?: AbortSignal;
    onChunk?: (completed: number, total: number, bytes: number) => void;
  },
): Promise<{ initSegment?: ArrayBuffer; segments: ArrayBuffer[]; totalBytes: number }> {
  if (!track.segments.length) throw new Error('Media playlist contains no downloadable segments.');
  if (track.segments.length > opts.maxSegments)
    throw new Error(
      `Media stream has ${track.segments.length} segments, exceeding the ${opts.maxSegments}-segment limit.`,
    );

  let usedBytes = opts.alreadyBytes ?? 0;
  let initSegment: ArrayBuffer | undefined;
  if (track.initUrl) {
    initSegment = await fetchBufferBounded(
      { url: track.initUrl },
      opts.maxBytes - usedBytes,
      opts.signal,
    );
    usedBytes += initSegment.byteLength;
  }

  const total = track.segments.length;
  const results = new Array<ArrayBuffer>(total);
  let nextIdx = 0;
  let completed = 0;
  const workers = Math.min(Math.max(1, opts.concurrency), total);

  const worker = async (): Promise<void> => {
    while (nextIdx < total) {
      if (opts.signal?.aborted) throw new DOMException('Media download cancelled.', 'AbortError');
      const idx = nextIdx++;
      const seg = track.segments[idx];
      if (!seg) continue;
      const buf = await fetchBufferBounded(seg, opts.maxBytes - usedBytes, opts.signal);
      usedBytes += buf.byteLength;
      if (usedBytes > opts.maxBytes)
        throw new Error('Media stream exceeds the 256 MiB local remux memory limit.');
      results[idx] = buf;
      completed++;
      opts.onChunk?.(completed, total, usedBytes);
    }
  };

  await Promise.all(Array.from({ length: workers }, () => worker()));
  return { ...(initSegment ? { initSegment } : {}), segments: results, totalBytes: usedBytes };
}

export function classifyRemuxMode(
  hasInit: boolean,
  hasSeparateAudio: boolean,
  isAudioOnly: boolean,
  firstSegmentBytes?: ArrayBuffer,
): RemuxWorkerRequest['mode'] {
  if (isAudioOnly) return 'remux-audio';
  if (hasSeparateAudio) return 'remux-av';
  if (hasInit) return 'remux-fmp4';
  if (firstSegmentBytes && firstSegmentBytes.byteLength >= 1) {
    const first = new Uint8Array(firstSegmentBytes, 0, 1)[0];
    if (first !== 0x47) return 'remux-fmp4';
  }
  return 'remux-ts';
}

export function runRemuxInWorker(
  request: RemuxWorkerRequest,
  signal?: AbortSignal,
): Promise<RemuxWorkerResponse> {
  const worker = new Worker(new URL('./remux-worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const transfer: ArrayBuffer[] = [...request.segments];
    if (request.initSegment) transfer.push(request.initSegment);
    if (request.audioInitSegment) transfer.push(request.audioInitSegment);
    if (request.audioSegments) transfer.push(...request.audioSegments);

    const stop = (): void => {
      signal?.removeEventListener('abort', onAbort);
      clearTimeout(timer);
      worker.terminate();
    };
    const onAbort = (): void => {
      stop();
      reject(new DOMException('Remux cancelled.', 'AbortError'));
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error('FFmpeg remux exceeded 120 seconds.'));
    }, 120_000);

    signal?.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = (event: MessageEvent<RemuxWorkerResponse>) => {
      stop();
      if (event.data.ok) resolve(event.data);
      else reject(new Error(event.data.error ?? 'FFmpeg remux failed.'));
    };
    worker.onerror = (err) => {
      stop();
      reject(new Error(err.message || 'FFmpeg remux worker crashed.'));
    };
    worker.postMessage(request, transfer);
  });
}

function suggestMediaFilename(masterUrl: string, ext: string): string {
  try {
    const name = new URL(masterUrl).pathname.split('/').pop() || 'media';
    const base = name.replace(/\.(m3u8|mpd|mp4|webm|ts)$/iu, '') || 'pageforge-media';
    const clean = base.replace(/[^a-z0-9._-]+/giu, '_').slice(0, 64);
    return `${clean}.${ext}`;
  } catch {
    return `pageforge-media.${ext}`;
  }
}

export async function remuxStream(
  manifest: ParsedManifest,
  variantId: string,
  options: RemuxOptions = {},
): Promise<RemuxOutput> {
  if (manifest.encrypted)
    throw new Error(manifest.encryptionReason ?? 'Encrypted/DRM streams are refused.');
  const maxBytes = options.maxBytes ?? MAX_REMUX_BYTES;
  const maxSegments = options.maxSegments ?? MAX_MEDIA_SEGMENTS;
  const concurrency = options.concurrency ?? 4;

  const variant = manifest.variants.find((v) => v.id === variantId) ?? manifest.variants[0];
  const audioCandidate = variant
    ? manifest.audioTracks.find((a) => !variant.audioGroup || a.groupId === variant.audioGroup)
    : manifest.audioTracks[0];

  if (!variant && !audioCandidate) throw new Error('Manifest has no selectable media variants.');

  if (!variant && audioCandidate) {
    const aTrack = await resolveAudioTrack(audioCandidate, options.signal);
    const fetchedA = await fetchTrackSegments(aTrack, {
      maxBytes,
      maxSegments,
      concurrency,
      ...(options.signal ? { signal: options.signal } : {}),
      onChunk: (completed, total, bytes) =>
        options.onProgress?.({ phase: 'fetching', completed, total, bytes }),
    });
    options.onProgress?.({
      phase: 'remuxing',
      completed: fetchedA.segments.length,
      total: fetchedA.segments.length,
      bytes: fetchedA.totalBytes,
    });
    const res = await runRemuxInWorker(
      {
        jobId: crypto.randomUUID(),
        mode: 'remux-audio',
        segments: fetchedA.segments,
        ...(fetchedA.initSegment ? { initSegment: fetchedA.initSegment } : {}),
        ...(options.coreUrl ? { coreUrl: options.coreUrl } : {}),
        ...(options.wasmUrl ? { wasmUrl: options.wasmUrl } : {}),
      },
      options.signal,
    );
    return {
      data: new Uint8Array(res.buffer ?? new ArrayBuffer(0)),
      mime: res.mime ?? 'audio/mp4',
      filename: suggestMediaFilename(manifest.masterUrl, 'm4a'),
      logs: res.logs,
    };
  }
  if (!variant) throw new Error('Manifest has no selectable video variants.');
  const chosenVariant = variant;
  const vTrack = await resolveVariantTrack(chosenVariant, options.signal);
  const fetchedV = await fetchTrackSegments(vTrack, {
    maxBytes,
    maxSegments,
    concurrency,
    ...(options.signal ? { signal: options.signal } : {}),
    onChunk: (completed, total, bytes) =>
      options.onProgress?.({ phase: 'fetching', completed, total, bytes }),
  });

  let fetchedA:
    { initSegment?: ArrayBuffer; segments: ArrayBuffer[]; totalBytes: number } | undefined;
  if (audioCandidate && chosenVariant.url !== audioCandidate.url) {
    const aTrack = await resolveAudioTrack(audioCandidate, options.signal);
    fetchedA = await fetchTrackSegments(aTrack, {
      maxBytes,
      maxSegments,
      concurrency,
      alreadyBytes: fetchedV.totalBytes,
      ...(options.signal ? { signal: options.signal } : {}),
      onChunk: (completed, total, bytes) =>
        options.onProgress?.({ phase: 'fetching', completed, total, bytes }),
    });
  }

  const mode = classifyRemuxMode(
    Boolean(fetchedV.initSegment),
    Boolean(fetchedA?.segments.length),
    false,
    fetchedV.segments[0],
  );
  const totalCount = fetchedV.segments.length + (fetchedA?.segments.length ?? 0);
  const totalBytes = fetchedA?.totalBytes ?? fetchedV.totalBytes;
  options.onProgress?.({
    phase: 'remuxing',
    completed: totalCount,
    total: totalCount,
    bytes: totalBytes,
  });

  const workerResult = await runRemuxInWorker(
    {
      jobId: crypto.randomUUID(),
      mode,
      segments: fetchedV.segments,
      ...(fetchedV.initSegment ? { initSegment: fetchedV.initSegment } : {}),
      ...(fetchedA ? { audioSegments: fetchedA.segments } : {}),
      ...(fetchedA?.initSegment ? { audioInitSegment: fetchedA.initSegment } : {}),
      ...(options.coreUrl ? { coreUrl: options.coreUrl } : {}),
      ...(options.wasmUrl ? { wasmUrl: options.wasmUrl } : {}),
    },
    options.signal,
  );
  return {
    data: new Uint8Array(workerResult.buffer ?? new ArrayBuffer(0)),
    mime: workerResult.mime ?? 'video/mp4',
    filename: suggestMediaFilename(manifest.masterUrl, 'mp4'),
    logs: workerResult.logs,
  };
}
