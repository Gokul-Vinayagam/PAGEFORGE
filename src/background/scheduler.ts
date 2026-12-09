import { queue, initializeQueue, RETRY_ALARM } from './queue';
import { readIntegration, INTEGRATION_KEY } from '../integration/settings';
import { scheduledAction } from '../integration/schedule';
const START = 'pageforge-start',
  STOP = 'pageforge-stop';
export async function syncSchedule(userAction = false): Promise<void> {
  if (!chrome.alarms || !(await chrome.permissions.contains({ permissions: ['alarms'] }))) return;
  const settings = await readIntegration();
  const session = await chrome.storage.session.get('pageforge.schedule-armed');
  const armed = userAction || session['pageforge.schedule-armed'] === true || settings.autoResume;
  await Promise.all([chrome.alarms.clear(START), chrome.alarms.clear(STOP)]);
  if (!armed) return;
  await chrome.storage.session.set({ 'pageforge.schedule-armed': true });
  // A missed stop wins over a missed start. Late alarms never silently extend a finished window.
  if (scheduledAction(settings, Date.now()) === 'stop') {
    await initializeQueue();
    await queue.pauseAll();
    await chrome.storage.local.set({
      [INTEGRATION_KEY]: { ...settings, startAt: null, stopAt: null },
    });
    return;
  }
  if (settings.startAt !== null)
    await chrome.alarms.create(START, { when: Math.max(Date.now() + 1000, settings.startAt) });
  if (settings.stopAt !== null)
    await chrome.alarms.create(STOP, { when: Math.max(Date.now() + 1000, settings.stopAt) });
}
let listening = false;
export function listenAlarms(): void {
  if (listening || !chrome.alarms?.onAlarm) return;
  listening = true;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (![START, STOP, RETRY_ALARM].includes(alarm.name)) return;
    void (async () => {
      await initializeQueue();
      const settings = await readIntegration();
      const armed =
        (await chrome.storage.session.get('pageforge.schedule-armed'))[
          'pageforge.schedule-armed'
        ] === true || settings.autoResume;
      if (alarm.name === RETRY_ALARM) {
        await queue.pump();
        return;
      }
      if (!armed) return;
      const action = scheduledAction(settings, Date.now());
      if (action === 'stop') {
        await queue.pauseAll();
        await chrome.storage.local.set({
          [INTEGRATION_KEY]: { ...settings, startAt: null, stopAt: null },
        });
      } else if (action === 'start' && alarm.name === START) {
        await queue.resumeAll();
        await chrome.storage.local.set({ [INTEGRATION_KEY]: { ...settings, startAt: null } });
      }
    })().catch(() => undefined);
  });
}
listenAlarms();
chrome.permissions.onAdded.addListener(listenAlarms);
