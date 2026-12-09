import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { EngineLimits } from '../downloads/types';
import { callDownloads } from './download-client';
import { isExtension } from './use-settings';

export function DownloadLimits({
  limits,
  run,
}: {
  limits: EngineLimits;
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [rate, setRate] = useState(limits.bytesPerSecond / 1024),
    [cap, setCap] = useState(limits.perHost);
  useEffect(() => {
    setRate(limits.bytesPerSecond / 1024);
    setCap(limits.perHost);
  }, [limits.bytesPerSecond, limits.perHost]);
  return (
    <form
      className="limits-bar"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await callDownloads({
            type: 'limits',
            limits: { perHost: cap, bytesPerSecond: rate * 1024 },
          });
          return 'Global download limits saved.';
        });
      }}
    >
      <label>
        Global limit (KiB/s; 0 = unlimited)
        <input
          type="number"
          min="0"
          max="1048576"
          value={rate}
          onChange={(event) => setRate(Number(event.target.value))}
        />
      </label>
      <label>
        Connections per host
        <input
          type="number"
          min="1"
          max="16"
          value={cap}
          onChange={(event) => setCap(Number(event.target.value))}
        />
      </label>
      <button type="submit" className="secondary" disabled={!isExtension}>
        Apply limits
      </button>
    </form>
  );
}
