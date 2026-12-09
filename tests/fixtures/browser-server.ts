import { createServer } from 'vite';
import { startRangeServer } from './range-server';
const fixture = await startRangeServer(4180);
const vite = await createServer({ server: { host: '127.0.0.1', port: 5176, strictPort: true } });
await vite.listen();
console.log('Browser engine fixture: http://127.0.0.1:5176/tests/fixtures/engine.html');
for (const event of ['SIGINT', 'SIGTERM'])
  process.on(event, () => {
    void Promise.all([fixture.close(), vite.close()]);
  });
