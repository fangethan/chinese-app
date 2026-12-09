import { daysLeft, noteLaunch } from '../../src/updates/install';

const now = new Date('2026-12-10T09:00:00Z');
const DAY = 86400000;

test('the first launch of a new install records the install date', () => {
  expect(noteLaunch(null, { isEnabled: true, isEmbeddedLaunch: true, updateId: 'build-1' }, now))
    .toEqual({ installedAt: now.toISOString(), embeddedId: 'build-1' });
});

test('later launches (built-in or updated) keep it; a reinstall starts it again', () => {
  const info = { installedAt: '2026-12-08T09:00:00.000Z', embeddedId: 'build-1' };
  expect(noteLaunch(info, { isEnabled: true, isEmbeddedLaunch: true, updateId: 'build-1' }, now)).toBe(info);
  expect(noteLaunch(info, { isEnabled: true, isEmbeddedLaunch: false, updateId: 'update-7' }, now)).toBe(info);
  expect(noteLaunch(info, { isEnabled: true, isEmbeddedLaunch: true, updateId: 'build-2' }, now))
    .toEqual({ installedAt: now.toISOString(), embeddedId: 'build-2' });
});

test('dev builds (updates off) don’t track an install', () => {
  expect(noteLaunch(null, { isEnabled: false, isEmbeddedLaunch: true, updateId: null }, now)).toBeNull();
});

test('days left before the 7-day free signing runs out', () => {
  expect(daysLeft({ installedAt: now.toISOString(), embeddedId: 'x' }, now)).toBe(7);
  expect(daysLeft({ installedAt: new Date(now.getTime() - 5.5 * DAY).toISOString(), embeddedId: 'x' }, now)).toBe(2);
  expect(daysLeft({ installedAt: new Date(now.getTime() - 9 * DAY).toISOString(), embeddedId: 'x' }, now)).toBe(0);
});
