export interface FFmpegCoreInstance {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
  };
  exec(...args: string[]): number;
  reset(): void;
  setLogger(cb: (entry: { type: string; message: string }) => void): void;
}

export interface RemuxWorkerRequest {
  jobId: string;
  mode: 'remux-ts' | 'remux-fmp4' | 'remux-av' | 'remux-audio';
  segments: ArrayBuffer[];
  initSegment?: ArrayBuffer;
  audioSegments?: ArrayBuffer[];
  audioInitSegment?: ArrayBuffer;
  coreUrl?: string;
  wasmUrl?: string;
}

export interface RemuxWorkerResponse {
  jobId: string;
  ok: boolean;
  buffer?: ArrayBuffer;
  mime?: string;
  logs: string[];
  error?: string;
}

let cachedCorePromise: Promise<FFmpegCoreInstance> | undefined;
let cachedKey = '';

function concatChunks(init: ArrayBuffer | undefined, chunks: ArrayBuffer[]): Uint8Array {
  let total = init ? init.byteLength : 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  if (init) {
    out.set(new Uint8Array(init), 0);
    offset += init.byteLength;
  }
  for (const c of chunks) {
    out.set(new Uint8Array(c), offset);
    offset += c.byteLength;
  }
  return out;
}

async function loadCore(coreUrl: string, wasmUrl: string): Promise<FFmpegCoreInstance> {
  const key = `${coreUrl}|${wasmUrl}`;
  if (cachedCorePromise && cachedKey === key) return cachedCorePromise;
  cachedKey = key;
  cachedCorePromise = (async () => {
    const mod = (await import(/* @vite-ignore */ coreUrl)) as {
      default: (opts: { mainScriptUrlOrBlob: string }) => Promise<FFmpegCoreInstance>;
    };
    const encodedHeader = btoa(JSON.stringify({ wasmURL: wasmUrl }));
    const core = await mod.default({
      mainScriptUrlOrBlob: `${coreUrl}#${encodedHeader}`,
    });
    return core;
  })().catch((err: unknown) => {
    cachedCorePromise = undefined;
    throw err;
  });
  return cachedCorePromise;
}

function safeUnlink(core: FFmpegCoreInstance, files: string[]): void {
  for (const file of files) {
    try {
      core.FS.unlink(file);
    } catch {
      // ignore missing virtual files
    }
  }
}

self.onmessage = (event: MessageEvent<RemuxWorkerRequest>) => {
  void handleRemux(event.data);
};

async function handleRemux(req: RemuxWorkerRequest): Promise<void> {
  const logs: string[] = [];
  const defaultBase = self.location.href;
  const coreUrl = req.coreUrl ?? new URL('/ffmpeg/ffmpeg-core.js', defaultBase).href;
  const wasmUrl = req.wasmUrl ?? new URL('/ffmpeg/ffmpeg-core.wasm', defaultBase).href;

  let core: FFmpegCoreInstance | undefined;
  const created: string[] = [];
  try {
    core = await loadCore(coreUrl, wasmUrl);
    core.setLogger(({ message }) => {
      if (logs.length < 120) logs.push(message);
    });

    let outName = 'out.mp4';
    let mime = 'video/mp4';
    let exitCode = -1;

    if (req.mode === 'remux-audio') {
      const audioBytes = concatChunks(
        req.audioInitSegment ?? req.initSegment,
        req.audioSegments ?? req.segments,
      );
      core.FS.writeFile('in_a.bin', audioBytes);
      created.push('in_a.bin', 'out.m4a');
      outName = 'out.m4a';
      mime = 'audio/mp4';
      exitCode = core.exec(
        '-i',
        'in_a.bin',
        '-vn',
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        'out.m4a',
      );
    } else if (req.mode === 'remux-av' && req.audioSegments?.length) {
      core.FS.writeFile('in_v.bin', concatChunks(req.initSegment, req.segments));
      core.FS.writeFile('in_a.bin', concatChunks(req.audioInitSegment, req.audioSegments));
      created.push('in_v.bin', 'in_a.bin', 'out.mp4');
      exitCode = core.exec(
        '-i',
        'in_v.bin',
        '-i',
        'in_a.bin',
        '-c',
        'copy',
        '-map',
        '0:v:0?',
        '-map',
        '1:a:0?',
        '-movflags',
        '+faststart',
        'out.mp4',
      );
    } else if (req.mode === 'remux-fmp4' || req.initSegment) {
      core.FS.writeFile('in_v.bin', concatChunks(req.initSegment, req.segments));
      created.push('in_v.bin', 'out.mp4');
      exitCode = core.exec('-i', 'in_v.bin', '-c', 'copy', '-movflags', '+faststart', 'out.mp4');
    } else {
      const tsBytes = concatChunks(undefined, req.segments);
      core.FS.writeFile('in.ts', tsBytes);
      created.push('in.ts', 'out.mp4');
      exitCode = core.exec(
        '-f',
        'mpegts',
        '-fflags',
        '+genpts',
        '-i',
        'in.ts',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        'out.mp4',
      );
    }

    if (exitCode !== 0) {
      throw new Error(
        `FFmpeg remux exited with code ${exitCode}. Logs: ${logs.slice(-10).join(' | ') || 'none'}`,
      );
    }

    const outBytes = core.FS.readFile(outName);
    const buffer = outBytes.slice().buffer;
    const response: RemuxWorkerResponse = { jobId: req.jobId, ok: true, buffer, mime, logs };
    self.postMessage(response, { transfer: [buffer] });
  } catch (err: unknown) {
    const response: RemuxWorkerResponse = {
      jobId: req.jobId,
      ok: false,
      logs,
      error: err instanceof Error ? err.message : 'FFmpeg remux worker failed.',
    };
    self.postMessage(response);
  } finally {
    if (core) {
      safeUnlink(core, created);
      core.reset();
    }
  }
}
