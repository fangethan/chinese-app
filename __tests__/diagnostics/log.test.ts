import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearLog, flushLog, formatReport, loadLog, logEvent, MAX_EVENTS, summarize } from '../../src/diagnostics/log';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(async () => { await AsyncStorage.clear(); await clearLog(); });

test('events are kept on the phone, newest last', async () => {
  logEvent('speech', { lang: 'mandarin', expected: '你好', heard: '你好', ok: true, outcome: 'correct' });
  logEvent('voice', { lang: 'cantonese', error: 'VoiceDidNotStart' });
  await flushLog();
  const log = await loadLog();
  expect(log.map((e) => e.kind)).toEqual(['speech', 'voice']);
  expect(typeof log[0].t).toBe('string');
});

test(`only the latest ${MAX_EVENTS} are kept`, async () => {
  for (let i = 0; i < MAX_EVENTS + 25; i++) logEvent('error', { where: 'x', message: String(i) });
  await flushLog();
  const log = await loadLog();
  expect(log).toHaveLength(MAX_EVENTS);
  expect(log[log.length - 1].data.message).toBe(String(MAX_EVENTS + 24));
});

test('a summary counts checks, dictation mismatches, offline checks, errors and crashes', () => {
  const t = new Date().toISOString();
  const s = summarize([
    { t, kind: 'speech', data: { expected: '你好', heard: '你好', ok: true, outcome: 'correct' } },
    { t, kind: 'speech', data: { expected: '四', heard: '是', ok: true, outcome: 'wrong' } },
    { t, kind: 'speech', data: { expected: '鱼', heard: '于', ok: true, outcome: 'correct' } }, // the same sound: nothing to fix
    { t, kind: 'speech', data: { expected: '妈', ok: false, reason: 'offline', outcome: 'correct' } },
    { t, kind: 'error', data: { where: 'lookup', message: 'x' } },
    { t, kind: 'crash', data: { message: 'boom' } },
  ]);
  expect(s).toEqual(expect.objectContaining({ speechChecks: 4, mismatches: 1, notChecked: 1, errors: 1, crashes: 1 }));
  expect(s.recentMismatches).toEqual([expect.objectContaining({ expected: '四', heard: '是' })]);
});

test('the shareable report lists mismatches and problems, with no recordings', () => {
  const t = '2026-12-10T10:00:00.000Z';
  const text = formatReport([
    { t, kind: 'speech', data: { lang: 'cantonese', expected: '返工', heard: '翻工', ok: true, outcome: 'wrong' } },
    { t, kind: 'crash', data: { message: 'Cannot read x' } },
  ], { app: 'Updated from your Mac' });
  expect(text).toMatch(/返工 → heard 翻工/);
  expect(text).toMatch(/Cannot read x/);
  expect(text).toMatch(/Updated from your Mac/);
});

test('a corrupt log starts afresh', async () => {
  await AsyncStorage.setItem('diagnostics.log', '{nope');
  expect(await loadLog()).toEqual([]);
});

test('an answer that isn’t on the list is not a dictation mismatch; it is counted on its own', () => {
  const ev = (data: Record<string, unknown>) => ({ t: '2026-12-10T00:00:00.000Z', kind: 'speech' as const, data });
  const s = summarize([
    ev({ expected: '我很好', heard: '还可以', ok: true, outcome: 'not-listed' }),
    ev({ expected: '你好', heard: '你好。', ok: true, outcome: 'correct' }),
    ev({ expected: '谢谢', heard: '谢谢！', ok: true, outcome: 'correct' }),
  ]);
  expect(s.mismatches).toBe(0);
  expect(s.notListed).toBe(1);
});

test('Clear is not undone by an event logged while it runs', async () => {
  logEvent('error', { message: 'old' });
  await flushLog();
  logEvent('error', { message: 'old-2' });
  const cleared = clearLog();
  logEvent('error', { message: 'new' });
  await cleared;
  await flushLog();
  const log = await loadLog();
  expect(log.map((e) => e.data.message)).toEqual(['new']);
});

test('"try again" results are counted, with how many were an unclear tone, so the rate can be measured', () => {
  const t = '2026-12-16T10:00:00.000Z';
  const events = [
    { t, kind: 'speech' as const, data: { expected: '马', ok: true, outcome: 'retry', retry: 'unsure' } },
    { t, kind: 'speech' as const, data: { expected: '马', ok: true, outcome: 'retry', retry: 'silence' } },
    { t, kind: 'speech' as const, data: { expected: '马', heard: '马', ok: true, outcome: 'correct' } },
  ];
  expect(summarize(events)).toEqual(expect.objectContaining({ tryAgain: 2, unclearTone: 1 }));
  expect(formatReport(events, {})).toMatch(/Try again: 2 of 3 \(tone unclear: 1\)/);
});
