import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const html = await readFile(new URL('./page.html', import.meta.url));
const server = createServer((request, response) => {
  if (request.url !== '/' && request.url !== '/fixture') {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(html);
});
server.listen(4179, '127.0.0.1', () => console.log('Fixture: http://127.0.0.1:4179'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
