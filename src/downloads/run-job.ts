import { Checkpoint } from './checkpoint';
import { hashFile } from './checksum';
import { canRetry, SourceChanged } from './errors';
import { delay, retryDelay } from './flow-control';
import { canResume, planSegments, probe } from './planner';
import { transferSegment } from './transfer';
import type { TransferContext } from './transfer';
import { receivedBytes } from './types';
import type { JobStore, SourceInfo } from './types';

export interface RunContext extends Omit<TransferContext, 'checkpoint'> {
  store: JobStore;
  changed: () => void;
}
async function inspect(context: RunContext): Promise<SourceInfo> {
  for (let attempt = 0; ; attempt++) {
    const release = await context.pool.acquire(new URL(context.job.url).hostname, context.signal);
    try {
      return await probe(context.job.url, context.signal, context.fetcher);
    } catch (error) {
      if (context.signal.aborted || !canRetry(error) || attempt >= 3) throw error;
    } finally {
      release();
    }
    await delay(retryDelay(attempt), context.signal);
  }
}
async function prepare(
  context: RunContext,
  forceSingle: boolean,
  checkpoint: Checkpoint,
): Promise<void> {
  const { job, sink } = context;
  job.status = 'probing';
  context.changed();
  const fresh = await inspect(context);
  if (job.expectedSize !== undefined && fresh.size !== job.expectedSize)
    throw new Error('Response size differs from the browser download. Original retained.');
  fresh.ranges = fresh.ranges && fresh.validator !== null && !forceSingle;
  const requiredSize = Math.max(
    0,
    ...job.segments.filter((part) => part.received > 0).map((part) => part.start + part.received),
  );
  const retained =
    job.source && canResume(job.source, fresh) && (await sink.size()) >= requiredSize;
  if (!retained) {
    const wasPartial = receivedBytes(job) > 0;
    await sink.truncate(0);
    job.segments = planSegments(fresh.size, job.connections, fresh.ranges);
    job.sha256 = null;
    job.message = wasPartial
      ? 'Stored bytes could not be validated. Restarted cleanly from byte zero.'
      : fresh.ranges
        ? 'Validated byte ranges.'
        : 'Using one stream. This server cannot safely resume byte ranges.';
  } else job.message = 'File validator and staged bytes checked. Resuming saved ranges.';
  job.source = fresh;
  await checkpoint.save(true);
}
async function transferAll(context: RunContext, checkpoint: Checkpoint): Promise<void> {
  const group = new AbortController();
  const signal = AbortSignal.any([context.signal, group.signal]);
  let firstError: unknown;
  const results = await Promise.allSettled(
    context.job.segments.map(async (segment) => {
      try {
        await transferSegment(
          {
            ...context,
            signal,
            progress: (bytes) => {
              checkpoint.wrote(bytes);
              context.progress(bytes);
            },
            checkpoint: (force) => checkpoint.save(force),
          },
          segment,
        );
      } catch (error) {
        if (!group.signal.aborted) {
          firstError = error;
          group.abort(error);
        }
        throw error;
      }
    }),
  );
  if (results.some((result) => result.status === 'rejected')) throw firstError;
}
export async function runJob(context: RunContext): Promise<void> {
  const { job, sink } = context;
  const checkpoint = new Checkpoint(job, sink, context.store);
  try {
    let forceSingle = false;
    for (let restart = 0; ; restart++) {
      await prepare(context, forceSingle, checkpoint);
      job.status = 'downloading';
      await checkpoint.save(true);
      context.changed();
      try {
        await transferAll(context, checkpoint);
        break;
      } catch (error) {
        if (context.signal.aborted || !(error instanceof SourceChanged) || restart >= 1)
          throw error;
        // All sibling requests have settled before clearing the shared file/map.
        forceSingle = error.forceSingle;
        await sink.truncate(0);
        job.segments = [];
        job.source = null;
        job.message = error.message;
      }
    }
    context.signal.throwIfAborted();
    const size = receivedBytes(job);
    if (job.source) job.source.size = size;
    await sink.truncate(size);
    if (job.checksum) {
      job.status = 'verifying';
      await checkpoint.save(true);
      context.changed();
      job.sha256 = await hashFile(sink, size, context.signal);
      if (job.expectedSha256 && job.expectedSha256 !== job.sha256)
        throw new Error(
          'SHA-256 mismatch. The staged file is not exportable; remove it and check the expected hash or source.',
        );
    }
    job.status = 'completed';
    job.message = job.checksum
      ? 'Download complete. SHA-256 computed' + (job.expectedSha256 ? ' and matched.' : '.')
      : 'Download complete. Ready to save to a folder.';
  } finally {
    await checkpoint.save(true);
  }
}
