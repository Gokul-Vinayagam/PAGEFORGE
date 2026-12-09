vi.mock('../../src/downloads/output', () => ({
  rememberOutput: vi.fn().mockResolvedValue(undefined),
}));
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveToFolder, saveWithBrowser } from '../../src/downloads/export';

const mocks = vi.hoisted(() => ({ list: vi.fn(), close: vi.fn(), staged: vi.fn() }));
vi.mock('../../src/downloads/storage/indexed-db', () => ({
  IndexedDbStore: class {
    list = mocks.list;
    close = mocks.close;
  },
}));
vi.mock('../../src/downloads/storage/opfs', () => ({ stagedFile: mocks.staged }));
beforeEach(() => {
  mocks.list.mockResolvedValue([
    { id: 'file', status: 'completed', url: 'https://example.test/file.bin', source: { size: 3 } },
  ]);
  mocks.staged.mockResolvedValue(new File([new Uint8Array([1, 2, 3])], 'file.bin'));
  mocks.close.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('opens the folder picker before storage reads and streams into a unique output', async () => {
  const chunks: number[] = [];
  const writable = new WritableStream<Uint8Array>({
    write: (chunk) => {
      chunks.push(...chunk);
    },
  });
  const handle = { createWritable: vi.fn().mockResolvedValue(writable) };
  const getFileHandle = vi
    .fn()
    .mockRejectedValueOnce(new DOMException('Absent', 'NotFoundError'))
    .mockResolvedValueOnce(handle);
  const picker = vi.fn(() => {
    expect(mocks.list).not.toHaveBeenCalled();
    return Promise.resolve({ getFileHandle });
  });
  vi.stubGlobal('window', { showDirectoryPicker: picker });
  expect(await saveToFolder('file')).toMatch(/^Saved file-.*\.bin/);
  expect(picker).toHaveBeenCalledWith({ mode: 'readwrite' });
  expect(chunks).toEqual([1, 2, 3]);
  expect(getFileHandle.mock.calls[1]?.[1]).toEqual({ create: true });
});

it('refuses an existing output name and a truncated staging file', async () => {
  const getFileHandle = vi.fn().mockResolvedValue({});
  vi.stubGlobal('window', { showDirectoryPicker: async () => ({ getFileHandle }) });
  await expect(saveToFolder('file')).rejects.toThrow('already exists');
  expect(getFileHandle).toHaveBeenCalledTimes(1);
  mocks.staged.mockResolvedValue(new File([], 'empty'));
  await expect(saveToFolder('file')).rejects.toThrow('truncated');
});

it('requires optional permission and enforces the 32 MiB browser-save ceiling', async () => {
  const request = vi.fn().mockResolvedValue(false),
    download = vi.fn();
  vi.stubGlobal('chrome', { permissions: { request }, downloads: { download } });
  await expect(saveWithBrowser('file')).rejects.toThrow('not granted');
  expect(mocks.list).not.toHaveBeenCalled();
  request.mockResolvedValue(true);
  mocks.list.mockResolvedValue([
    {
      id: 'file',
      status: 'completed',
      url: 'https://example.test/file',
      source: { size: 33554433 },
    },
  ]);
  mocks.staged.mockResolvedValue({ size: 33554433 });
  await expect(saveWithBrowser('file')).rejects.toThrow('limited to 32 MiB');
  expect(download).not.toHaveBeenCalled();
});

it('saves a small disk-backed file and cleans up its object URL and scoped listener', async () => {
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fixture');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  const addListener = vi.fn(),
    removeListener = vi.fn();
  const download = vi.fn().mockResolvedValue(12);
  vi.stubGlobal('chrome', {
    permissions: { request: vi.fn().mockResolvedValue(true) },
    downloads: {
      download,
      search: vi.fn().mockResolvedValue([{ state: 'complete' }]),
      onChanged: { addListener, removeListener },
    },
  });
  await expect(saveWithBrowser('file')).resolves.toContain('completed');
  expect(create).toHaveBeenCalledWith(expect.any(File));
  expect(download).toHaveBeenCalledWith({
    url: 'blob:fixture',
    filename: 'file.bin',
    saveAs: true,
    conflictAction: 'uniquify',
  });
  expect(removeListener).toHaveBeenCalledWith(addListener.mock.calls[0]?.[0]);
  expect(revoke).toHaveBeenCalledWith('blob:fixture');
});

it('does not export a failed checksum record', async () => {
  mocks.list.mockResolvedValue([{ id: 'file', status: 'failed' }]);
  vi.stubGlobal('window', { showDirectoryPicker: async () => ({}) });
  await expect(saveToFolder('file')).rejects.toThrow('Only completed');
  expect(mocks.staged).not.toHaveBeenCalled();
});
