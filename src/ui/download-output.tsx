import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { browserOutput } from '../downloads/output';
import { ensurePermissions } from '../shared/permissions';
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
    const check = (): void => {
      void chrome.permissions
        .contains({ permissions: ['downloads.open', 'downloads'] })
        .then(setCanOpen);
    };
    check();
    chrome.permissions.onAdded.addListener(check);
    chrome.permissions.onRemoved.addListener(check);
    return () => {
      chrome.permissions.onAdded.removeListener(check);
      chrome.permissions.onRemoved.removeListener(check);
    };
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
              const allowed = await ensurePermissions({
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
