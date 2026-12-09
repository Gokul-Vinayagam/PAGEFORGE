import { readFile } from 'node:fs/promises';
/** Sum RSS of this test process and its browser descendants. Linux-only; excludes filesystem cache. */
export async function processTreeRss(root = process.pid): Promise<number | null> {
  let rss = 0;
  const pending = [root],
    visited = new Set<number>();
  while (pending.length) {
    const pid = pending.pop();
    if (!pid || visited.has(pid)) continue;
    visited.add(pid);
    try {
      const [status, children] = await Promise.all([
        readFile(`/proc/${pid}/status`, 'utf8'),
        readFile(`/proc/${pid}/task/${pid}/children`, 'utf8'),
      ]);
      rss += Number(/^VmRSS:\s+(\d+)/mu.exec(status)?.[1] ?? 0) * 1024;
      pending.push(...children.trim().split(/\s+/u).filter(Boolean).map(Number));
    } catch {
      /* A browser process may exit during sampling. */
    }
  }
  return rss > 0 ? rss : null;
}
