import type { QueueState } from '../integration/queue';
import { DownloadIntegration } from './download-integration';
import { DownloadBatch } from './download-batch';
import { DownloadGrants } from './download-grants';
import { integrationCall } from './integration-client';
import { category } from '../integration/category';
import type { FoundLink } from '../integration/links';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Settings } from '../shared/settings';
import type { EngineSnapshot } from '../downloads/types';
import { DOWNLOAD_CHANNEL } from '../downloads/transport/protocol';
import { explain } from '../downloads/errors';
import { Notice, PageLayout } from './components';
import { isExtension } from './use-settings';
import { callDownloads } from './download-client';
import { DownloadAdd } from './download-add';
import { DownloadLimits } from './download-limits';
import { DownloadRow } from './download-job';

export function Downloads({ settings }: { settings: Settings }): ReactNode {
  const [queue, setQueue] = useState<QueueState>({ running: true, entries: [] });
  const [found, setFound] = useState<FoundLink[]>([]),
    [pendingUrl, setPendingUrl] = useState(''),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState('all');
  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    jobs: [],
    limits: { perHost: 6, bytesPerSecond: 0 },
    metrics: { activeConnections: 0, peakConnections: 0, maxChunkBytes: 0 },
  });
  const [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isExtension) return;
    void integrationCall({ type: 'pending' })
      .then((result) => {
        setFound(result.links ?? []);
        setPendingUrl(result.url ?? '');
      })
      .catch(() => undefined);
    const queueChannel = new BroadcastChannel('pageforge-queue-events-v1');
    queueChannel.onmessage = (event: MessageEvent<QueueState>) => setQueue(event.data);
    void integrationCall({ type: 'get' })
      .then((result) => {
        if (result.queue) setQueue(result.queue);
      })
      .catch(() => undefined);
    const channel = new BroadcastChannel(DOWNLOAD_CHANNEL);
    channel.onmessage = (event: MessageEvent<EngineSnapshot>) => setSnapshot(event.data);
    let mounted = true;
    void callDownloads({ type: 'list' })
      .then((result) => {
        if (mounted) setSnapshot(result.snapshot);
      })
      .catch((error: unknown) => {
        if (mounted) {
          setFailed(true);
          setMessage(explain(error));
        }
      });
    return () => {
      mounted = false;
      channel.close();
      queueChannel.close();
    };
  }, []);
  async function run(action: () => Promise<string>): Promise<void> {
    setFailed(false);
    setMessage('');
    try {
      setMessage(await action());
      setSnapshot((await callDownloads({ type: 'list' })).snapshot);
    } catch (error) {
      setFailed(true);
      setMessage(
        error instanceof DOMException && error.name === 'AbortError'
          ? 'Save cancelled. Your staged copy is retained.'
          : explain(error),
      );
    }
  }
  return (
    <PageLayout title="A home for every download." eyebrow="WORKSPACE / DOWNLOADS">
      <p className="lede">Stream to local staging, resume safely, and save when you’re ready.</p>
      <DownloadAdd settings={settings} run={run} pendingUrl={pendingUrl} />
      <DownloadIntegration run={run} />
      <DownloadBatch found={found} run={run} />
      <DownloadGrants settings={settings} run={run} />
      <DownloadLimits limits={snapshot.limits} run={run} />
      <Notice message={message} error={failed} />
      <div className="download-list-heading">
        <h2>
          Downloads · {snapshot.jobs.length}{' '}
          <small>
            Queue {queue.running ? 'running' : 'paused'} ·{' '}
            {
              queue.entries.filter((entry) => entry.state === 'waiting' || entry.state === 'retry')
                .length
            }{' '}
            waiting
          </small>
        </h2>
        <button
          className="text-button"
          disabled={!isExtension}
          onClick={() => {
            void run(async () => 'Status refreshed.');
          }}
        >
          Refresh status
        </button>
      </div>
      {!snapshot.jobs.length && (
        <section className="empty-state">
          <h2>Ready for the first byte.</h2>
          <p>
            Add a direct URL above. Files stay in local staging until you save them. Use integration
            settings to opt into interception or schedule the queue.
          </p>
        </section>
      )}
      <div className="download-fields">
        <label>
          Search downloads
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          Category
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {['all', 'video', 'audio', 'docs', 'archives', 'programs', 'other'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      {snapshot.jobs
        .filter(
          (job) =>
            (filter === 'all' || category(job.filename) === filter) &&
            (job.filename + ' ' + new URL(job.url).host)
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .map((job) => (
          <DownloadRow
            key={job.id}
            job={job}
            run={run}
            queued={queue.entries.some(
              (entry) => entry.id === job.id && ['waiting', 'retry'].includes(entry.state),
            )}
          />
        ))}
      <p className="help">
        Interrupted jobs recover as paused. Closing this manager does not intentionally stop
        transfers, but browser/worker termination can. A resumed file is validated before stored
        bytes are reused. URLs and files remain on this device.
      </p>
    </PageLayout>
  );
}
