import { filterLinks } from './links';
import type { FoundLink } from './links';
self.onmessage = (
  event: MessageEvent<{ links: FoundLink[]; extensions: string; pattern: string }>,
) => {
  try {
    postMessage({
      links: filterLinks(event.data.links, event.data.extensions, event.data.pattern),
    });
  } catch {
    postMessage({ error: 'Invalid link filter or regular expression.' });
  }
};
