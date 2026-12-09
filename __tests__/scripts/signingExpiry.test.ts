import { execFileSync } from 'node:child_process';
import path from 'node:path';

const pick = (entries: unknown[], id: string) => JSON.parse(execFileSync('node', ['--input-type=module', '-e',
  `import { pickExpiry } from ${JSON.stringify(path.resolve('scripts/signing-expiry.mjs'))};` +
  `console.log(JSON.stringify(pickExpiry(${JSON.stringify(entries)}, ${JSON.stringify(id)})));`], { encoding: 'utf8' }));

test('picks the latest expiry among profiles for this app only', () => {
  const entries = [
    { appId: 'ABC123.com.personal.sheng', expires: '2026-12-14T19:44:43Z' },
    { appId: 'ABC123.com.personal.sheng', expires: '2026-12-08T10:00:00Z' },
    { appId: 'ABC123.com.other.app', expires: '2027-01-01T00:00:00Z' },
    { appId: 'ABC123.*', expires: '2027-02-01T00:00:00Z' },
  ];
  expect(pick(entries, 'com.personal.sheng')).toBe('2026-12-14T19:44:43Z');
  expect(pick([], 'com.personal.sheng')).toBeNull();
});
