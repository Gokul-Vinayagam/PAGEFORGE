import type { ParsedList } from './types';
export function parseInWorker(text: string): Promise<ParsedList> {
  const worker = new Worker(new URL('./parser-worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const stop = (): void => {
      clearTimeout(timer);
      worker.terminate();
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error('Filter parsing exceeded 5 seconds.'));
    }, 5000);
    worker.onmessage = (e: MessageEvent<{ result?: ParsedList; error?: string }>) => {
      stop();
      if (e.data.result) resolve(e.data.result);
      else reject(new Error(e.data.error ?? 'Parse failed.'));
    };
    worker.onerror = () => {
      stop();
      reject(new Error('Filter worker failed.'));
    };
    worker.postMessage(text);
  });
}
