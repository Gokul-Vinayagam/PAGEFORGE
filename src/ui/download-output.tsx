import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { browserOutput } from '../downloads/output';
export function DownloadOutput({
  id,
  refresh,
  run,
}: {
  id: string;
  refresh: boolean;
  run: (action: () => Promise<string>) => Promise<void>;
}): ReactNode {
  const [downloadId, setDownloadId] = useState<number | null>(null),
    [canOpen, setCanOpen] = useState(false);
  useEffect(() => {
    void browserOutput(id)
      .then(setDownloadId)
      .catch(() => undefined);
    void chrome.permissions
      .contains({ permissions: ['downloads.open', 'downloads'] })
      .then(setCanOpen);
  }, [id, refresh]);
  if (downloadId === null)
    return (
      <p className="help">
        Open/show actions become available for browser-saved files. Folder-picker outputs have no
        browser download ID.
      </p>
    );
  return (
    <div className="download-actions">
      <button
        className="secondary"
        onClick={() => {
          void run(async () => {
            chrome.downloads.show(downloadId);
            return 'Requested file location in your file manager.';
          });
        }}
      >
        Show in folder
      </button>
      {canOpen ? (
        <button
          className="secondary"
          onClick={() => {
            void run(async () => {
              await chrome.downloads.open(downloadId);
              return 'Requested file opening.';
            });
          }}
        >
          Open file
        </button>
      ) : (
        <button
          className="secondary"
          onClick={() => {
            void run(async () => {
              const allowed = await chrome.permissions.request({
                permissions: ['downloads.open', 'downloads'],
              });
              setCanOpen(allowed);
              if (!allowed) throw new Error('File-opening permission declined.');
              return 'Permission granted. Click Open file to launch this saved file.';
            });
          }}
        >
          Enable file opening
        </button>
      )}
    </div>
  );
}
