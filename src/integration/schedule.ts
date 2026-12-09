import type { IntegrationSettings } from './settings';
export function scheduledAction(
  settings: Pick<IntegrationSettings, 'startAt' | 'stopAt'>,
  now: number,
): 'start' | 'stop' | 'none' {
  if (settings.stopAt !== null && now >= settings.stopAt) return 'stop';
  if (settings.startAt !== null && now >= settings.startAt) return 'start';
  return 'none';
}
export function validateSchedule(
  settings: Pick<IntegrationSettings, 'startAt' | 'stopAt'>,
  now: number,
): void {
  for (const at of [settings.startAt, settings.stopAt])
    if (at !== null && at <= now) throw new Error('Choose future schedule times.');
  if (settings.startAt !== null && settings.stopAt !== null && settings.stopAt <= settings.startAt)
    throw new Error('Stop time must be later than start time.');
}
