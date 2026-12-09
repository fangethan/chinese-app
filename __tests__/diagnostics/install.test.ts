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

import { expiryFromProfile, signingDaysLeft } from '../../src/updates/install';

const profile = (date: string) => {
  const xml = `<?xml version="1.0"?><plist><dict><key>CreationDate</key><date>2026-12-01T00:00:00Z</date>` +
    `<key>ExpirationDate</key>\n\t<date>${date}</date><key>Name</key><string>x</string></dict></plist>`;
  // The real file wraps the plist in binary CMS signing data.
  return new Uint8Array([0x30, 0x82, 0xff, 0x00, ...Array.from(xml, (c) => c.charCodeAt(0)), 0xa0, 0x00]);
};

test('reads the signing expiry from the provisioning profile inside the app', () => {
  expect(expiryFromProfile(profile('2026-12-15T10:00:00Z'))).toBe('2026-12-15T10:00:00Z');
  expect(expiryFromProfile(new Uint8Array([1, 2, 3]))).toBeNull();
});

test('days left come from the real expiry when known (a reinstall may reuse an older profile)', () => {
  const info = { installedAt: now.toISOString(), embeddedId: 'x', expiresAt: new Date(now.getTime() + 2.5 * DAY).toISOString() };
  expect(signingDaysLeft(info, now)).toBe(2);
  expect(signingDaysLeft({ installedAt: now.toISOString(), embeddedId: 'x' }, now)).toBe(7);
});

test('a clock set backwards never shows more than 7 days or negative days', () => {
  const future = { installedAt: new Date(now.getTime() + 3 * DAY).toISOString(), embeddedId: 'x' };
  expect(daysLeft(future, now)).toBe(7);
});
