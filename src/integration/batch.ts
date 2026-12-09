import { downloadUrl } from '../downloads/input';
export const BATCH_CAP = 200;
/** One numeric range per line; hard limits are checked before allocating expanded strings. */
export function expandBatch(text: string): string[] {
  if (text.length > 100000) throw new Error('Batch input is limited to 100,000 characters.');
  const results: string[] = [];
  for (const line of text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)) {
    const match = /\[(\d{1,6})-(\d{1,6})\]/u.exec(line);
    if (!match) {
      if (line.includes('[') || line.includes(']'))
        throw new Error(
          'Use numeric patterns such as file[001-050].jpg; IPv6 literals are not supported in batch input.',
        );
      if (results.length >= BATCH_CAP) throw new Error('Expand at most 200 URLs per batch.');
      results.push(downloadUrl(line).href);
      continue;
    }
    const first = match[1] ?? '',
      last = match[2] ?? '',
      start = Number(first),
      end = Number(last);
    if (end < start || end - start + 1 > BATCH_CAP - results.length)
      throw new Error('Range must ascend and the complete batch must contain at most 200 URLs.');
    const before = line.slice(0, match.index),
      after = line.slice(match.index + match[0].length);
    if ((before + after).includes('[') || (before + after).includes(']'))
      throw new Error('Use one numeric range per line.');
    const width = /^0/u.test(first) || /^0/u.test(last) ? Math.max(first.length, last.length) : 0;
    for (let i = start; i <= end; i++)
      results.push(downloadUrl(before + String(i).padStart(width, '0') + after).href);
  }
  if (!results.length) throw new Error('Enter at least one URL.');
  return [...new Set(results)];
}
