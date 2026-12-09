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
    { t, kind: 'speech', data: { expected: '妈', ok: false, reason: 'offline', outcome: 'correct' } },
    { t, kind: 'error', data: { where: 'lookup', message: 'x' } },
    { t, kind: 'crash', data: { message: 'boom' } },
  ]);
  expect(s).toEqual(expect.objectContaining({ speechChecks: 3, mismatches: 1, notChecked: 1, errors: 1, crashes: 1 }));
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
