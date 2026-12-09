import type { FoundLink } from './links';
export function runLinkFilter(
  links: FoundLink[],
  extensions: string,
  pattern: string,
): Promise<FoundLink[]> {
  const worker = new Worker(new URL('./filter-worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error('Filter exceeded its time budget. Simplify the regex.'));
    }, 1000);
    worker.onmessage = (event: MessageEvent<{ links?: FoundLink[]; error?: string }>) => {
      clearTimeout(timer);
      worker.terminate();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.links ?? []);
    };
    worker.onerror = () => {
      clearTimeout(timer);
      worker.terminate();
      reject(new Error('Link filter failed.'));
    };
    worker.postMessage({ links, extensions, pattern });
  });
}
