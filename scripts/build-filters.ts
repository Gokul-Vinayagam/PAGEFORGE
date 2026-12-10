import { mkdir, writeFile } from 'node:fs/promises';
import { format } from 'prettier';
import { staticRules } from '../src/blocker/compile';
await mkdir('public/rules', { recursive: true });
for (const [id, rules] of Object.entries(staticRules()))
  await writeFile(
    `public/rules/${id}.json`,
    await format(JSON.stringify(rules), { parser: 'json' }),
  );
