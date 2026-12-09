import type { DownloadEngine } from '../engine';
import { parseCommand } from './protocol';
import type { EngineResult } from './protocol';

export async function dispatch(engine: DownloadEngine, raw: unknown): Promise<EngineResult> {
  const command = parseCommand(raw);
  let id: string | undefined;
  switch (command.type) {
    case 'list':
      break;
    case 'add':
    case 'stage':
      id = await engine.add(command.input, command.type === 'stage');
      break;
    case 'limits':
      await engine.setLimits(command.limits);
      break;
    case 'pause-all':
      await engine.shutdown();
      break;
    default:
      await engine[command.type](command.id);
  }
  return { snapshot: engine.snapshot(), ...(id ? { id } : {}) };
}
