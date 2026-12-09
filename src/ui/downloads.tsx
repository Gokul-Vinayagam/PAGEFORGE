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
  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    jobs: [],
    limits: { perHost: 6, bytesPerSecond: 0 },
    metrics: { activeConnections: 0, peakConnections: 0, maxChunkBytes: 0 },
  });
  const [message, setMessage] = useState(''),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isExtension) return;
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
      <DownloadAdd settings={settings} run={run} />
      <DownloadLimits limits={snapshot.limits} run={run} />
      <Notice message={message} error={failed} />
      <div className="download-list-heading">
        <h2>Downloads · {snapshot.jobs.length}</h2>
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
            Add a direct URL above. Files stay in local staging until you save them. Browser
            download interception is not enabled.
          </p>
        </section>
      )}
      {snapshot.jobs.map((job) => (
        <DownloadRow key={job.id} job={job} run={run} />
      ))}
      <p className="help">
        Interrupted jobs recover as paused. Closing this manager does not intentionally stop
        transfers, but browser/worker termination can. A resumed file is validated before stored
        bytes are reused. URLs and files remain on this device.
      </p>
    </PageLayout>
  );
}
