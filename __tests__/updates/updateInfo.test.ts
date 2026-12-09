import { appCodeLabel } from '../../src/updates/updateInfo';

test('says whether the app runs its built-in code or an update from your Mac (with the date)', () => {
  expect(appCodeLabel({ isEnabled: false, isEmbeddedLaunch: true, createdAt: null })).toBe('Built-in (updates off)');
  expect(appCodeLabel({ isEnabled: true, isEmbeddedLaunch: true, createdAt: null })).toBe('Built-in');
  expect(appCodeLabel({ isEnabled: true, isEmbeddedLaunch: false, createdAt: new Date('2026-12-09T10:30:00Z') }))
    .toMatch(/^Updated from your Mac · .*2026/);
});
