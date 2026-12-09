import { useState } from 'react';
import type { ReactNode } from 'react';
import { parseAdd, hostPattern } from '../downloads/input';
import { pageRestriction } from '../shared/site-policy';
import type { Settings } from '../shared/settings';
import type { EngineCommand } from '../downloads/transport/protocol';
import { isExtension } from './use-settings';
import { callDownloads } from './download-client';

export function DownloadAdd({
  settings,
  run,
}: {
  settings: Settings;
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [url, setUrl] = useState(''),
    [connections, setConnections] = useState(4),
    [checksum, setChecksum] = useState(false),
    [expected, setExpected] = useState('');
  const [adding, setAdding] = useState(false);
  async function submit(): Promise<void> {
    setAdding(true);
    await run(async () => {
      const input = parseAdd({
        url,
        connections,
        checksum,
        expectedSha256: checksum && expected.trim() ? expected.trim() : null,
      });
      const restriction = pageRestriction(input.url, settings.neverTouch);
      if (restriction) throw new Error(restriction);
      if (!(await chrome.permissions.request({ origins: [hostPattern(input.url)] })))
        throw new Error('Host access was declined. No download was started.');
      const command: EngineCommand = { type: 'add', input };
      await callDownloads(command);
      setUrl('');
      return 'Download added. Progress is staged locally; choose Save when it completes.';
    });
    setAdding(false);
  }
  return (
    <form
      className="card download-add"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2>Add a direct download</h2>
      <label>
        File URL
        <input
          type="url"
          required
          placeholder="https://example.com/file.zip"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      <div className="download-fields">
        <label>
          Connections
          <select
            value={connections}
            onChange={(event) => setConnections(Number(event.target.value))}
          >
            {Array.from({ length: 16 }, (_, i) => (
              <option key={i + 1}>{i + 1}</option>
            ))}
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={checksum}
            onChange={(event) => setChecksum(event.target.checked)}
          />{' '}
          Compute SHA-256
        </label>
        <button className="primary" disabled={!isExtension || adding} type="submit">
          {adding ? 'Adding…' : 'Add download'}
        </button>
      </div>
      {checksum && (
        <label>
          Expected SHA-256 (optional)
          <input
            value={expected}
            onChange={(event) => setExpected(event.target.value)}
            placeholder="64 hexadecimal characters; leave blank to compute only"
          />
        </label>
      )}
      <p className="help">
        Permission is requested for the URL’s host and scheme (all ports). Public direct files only:
        redirects and login credentials are not replayed. More connections are not guaranteed to be
        faster.
      </p>
    </form>
  );
}
