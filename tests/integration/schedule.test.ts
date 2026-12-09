import { expect, it } from 'vitest';
import { scheduledAction, validateSchedule } from '../../src/integration/schedule';
it('prioritizes a missed stop and never runs before the window', () => {
  const settings = { startAt: 100, stopAt: 200 };
  expect(scheduledAction(settings, 50)).toBe('none');
  expect(scheduledAction(settings, 100)).toBe('start');
  expect(scheduledAction(settings, 201)).toBe('stop');
  expect(scheduledAction({ startAt: null, stopAt: null }, 300)).toBe('none');
});
it('rejects past or inverted times', () => {
  expect(() => validateSchedule({ startAt: 200, stopAt: 100 }, 0)).toThrow();
  expect(() => validateSchedule({ startAt: 10, stopAt: null }, 10)).toThrow();
  expect(() => validateSchedule({ startAt: 100, stopAt: 200 }, 50)).not.toThrow();
});
