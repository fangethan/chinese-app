import { transcriptOutcome } from '../../src/feedback/transcript';

const pass = { accuracy: 100, errorType: 'None' };
const miss = { accuracy: 0, errorType: 'Mispronunciation' };

test('exact match (punctuation ignored) passes every char', () => {
  expect(transcriptOutcome('你好。', '你好')).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好' });
});
test('same length marks only the wrong char', () => {
  expect(transcriptOutcome('你 老', '你好')).toEqual({ ok: true, perSyllable: [pass, miss], heard: '你老' });
});
test('different length fails every char', () => {
  expect(transcriptOutcome('你', '你好')).toEqual({ ok: true, perSyllable: [miss, miss], heard: '你' });
});
test('empty transcript fails every char', () => {
  expect(transcriptOutcome('', '事')).toEqual({ ok: true, perSyllable: [miss], heard: '' });
});

const per = (o: ReturnType<typeof transcriptOutcome>) => { if (!o.ok) throw new Error('not ok'); return o.perSyllable; };

test('digits from the recognizer count as the Chinese numerals they stand for', () => {
  expect(per(transcriptOutcome('8', '八'))[0].errorType).toBe('None');
  expect(per(transcriptOutcome('10', '十'))[0].errorType).toBe('None');
  expect(per(transcriptOutcome('23', '二十三')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('1个', '一个')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('9', '八'))[0].errorType).toBe('Mispronunciation');
});
