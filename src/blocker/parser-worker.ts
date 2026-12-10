import { parseList } from './parser';
self.onmessage = (event: MessageEvent<unknown>) => {
  try {
    if (typeof event.data !== 'string') throw new Error('Invalid input.');
    postMessage({ result: parseList(event.data) });
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message : 'Parse failed.' });
  }
};
