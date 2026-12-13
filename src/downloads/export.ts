import { rememberOutput } from './output';
import { IndexedDbStore } from './storage/indexed-db';
import { stagedFile } from './storage/opfs';
import { safeFilename } from './input';
import { ensurePermissions } from '../shared/permissions';
import { SMALL_FILE_LIMIT } from './types';

async function completedFile(id: string): Promise<{ file: File; filename: string }> {
  const store = new IndexedDbStore();
  try {
    const job = (await store.list()).find((item) => item.id === id);
    if (job?.status !== 'completed')
      throw new Error('Only completed, verified downloads can be saved.');
    const file = await stagedFile(id);
    if (file.size !== job.source?.size)
      throw new Error('Local staging is missing or truncated. Download this file again.');
    return { file, filename: job.filename || safeFilename(job.url) };
  } finally {
    await store.close();
  }
}
export async function saveToFolder(id: string): Promise<string> {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (!picker)
    throw new Error(
      'Folder selection is unavailable. Use the browser-save option for files up to 32 MiB.',
    );
  // First async operation is the picker, preserving transient activation from the button click.
  const directory = await picker.call(window, { mode: 'readwrite' });
  const { file, filename } = await completedFile(id);
  const dot = filename.lastIndexOf('.');
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : '';
  const uniqueName = `${stem}-${crypto.randomUUID().slice(0, 8)}${extension}`;
  try {
    await directory.getFileHandle(uniqueName);
    throw new Error(
      'The generated output name already exists. Click Save again to choose a new name.',
    );
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
  }
  const output = await directory.getFileHandle(uniqueName, { create: true });
  const writable = await output.createWritable();
  // pipeTo applies backpressure; the browser copies disk-backed File chunks, never arrayBuffer().
  await file.stream().pipeTo(writable);
  return `Saved ${uniqueName}. The staged copy remains until you remove it.`;
}
export async function saveWithBrowser(id: string): Promise<string> {
  if (!(await ensurePermissions({ permissions: ['downloads'] })))
    throw new Error('Browser-save permission was not granted.');
  const { file, filename } = await completedFile(id);
  if (file.size > SMALL_FILE_LIMIT)
    throw new Error(
      'Browser-save fallback is limited to 32 MiB. Use Save to folder for larger files.',
    );
  const url = URL.createObjectURL(file);
  try {
    const downloadId = await chrome.downloads.download({
      url,
      filename,
      saveAs: true,
      conflictAction: 'uniquify',
    });
    // Observe only this explicitly requested save. No creation/filename interception is registered.
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          finish(
            new Error(
              'Browser save did not finish within five minutes. Check the browser Downloads page.',
            ),
          ),
        300000,
      );
      const finish = (error?: Error): void => {
        clearTimeout(timer);
        chrome.downloads.onChanged.removeListener(changed);
        if (error) reject(error);
        else resolve();
      };
      const changed = (delta: chrome.downloads.DownloadDelta): void => {
        if (delta.id !== downloadId) return;
        if (delta.state?.current === 'complete') finish();
        else if (delta.state?.current === 'interrupted')
          finish(new Error('Browser save was interrupted. Your staged copy is retained.'));
      };
      chrome.downloads.onChanged.addListener(changed);
      void chrome.downloads
        .search({ id: downloadId })
        .then(([item]) => {
          if (item?.state === 'complete') finish();
          else if (item?.state === 'interrupted')
            finish(new Error('Browser save was interrupted.'));
        })
        .catch((error: unknown) =>
          finish(error instanceof Error ? error : new Error('Cannot check browser save status.')),
        );
    });
    await rememberOutput(id, downloadId);
    return 'Browser save completed. Your staged copy is retained.';
  } finally {
    URL.revokeObjectURL(url);
  }
}
