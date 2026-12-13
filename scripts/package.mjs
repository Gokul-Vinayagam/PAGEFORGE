import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const files = {};
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === '_metadata') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else files[relative('dist', path).replaceAll('\\', '/')] = new Uint8Array(await readFile(path));
  }
}
await collect('dist');
await mkdir('artifacts', { recursive: true });
await writeFile('artifacts/pageforge-extension.zip', zipSync(files));
console.log('Created artifacts/pageforge-extension.zip; extract it before Load unpacked.');
