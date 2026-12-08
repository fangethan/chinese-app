import { expandAnswers, matchAnswer } from '../../src/lessons/openAnswer';

const slots = {
  country: [
    { id: 's1', text: '美国', roman: 'mei3 guo2', english: 'America' },
    { id: 's2', text: '英国', roman: 'ying1 guo2', english: 'Britain' },
  ],
};
const answers = expandAnswers('mandarin', 'L', [
  { text: '我是{country}人', roman: 'wo3 shi4 {country} ren2' },
  { text: '{country}人', roman: '{country} ren2' },
  { text: '三十块', roman: 'san1 shi2 kuai4' },
], slots);

test('patterns expand into checked items, one per slot word', () => {
  expect(answers.map((a) => a.text)).toEqual(['我是美国人', '我是英国人', '美国人', '英国人', '三十块']);
  expect(answers[0].syllables.map((s) => s.base + s.tone).join(' ')).toBe('wo3 shi4 mei3 guo2 ren2');
  expect(new Set(answers.map((a) => a.id)).size).toBe(answers.length);
  expect(answers[0].id).toBe('L~1');
});

test('an exact answer matches, with spelling variants and digits', () => {
  expect(matchAnswer('我是英国人。', answers)).toEqual({ kind: 'match', item: answers[1] });
  expect(matchAnswer('30块', answers)).toEqual({ kind: 'match', item: answers[4] });
});

test('a near miss of a listed answer is an attempt at it (graded, and fails)', () => {
  expect(matchAnswer('我是没国人', answers)).toEqual({ kind: 'attempt', item: answers[0] });
});

test('anything else is not an answer the app can check, with the closest one to show', () => {
  const r = matchAnswer('我喜欢喝茶', answers);
  expect(r.kind).toBe('none');
  expect(matchAnswer('', answers).kind).toBe('none');
});

test('unknown slot names are a content error', () => {
  expect(() => expandAnswers('mandarin', 'L', [{ text: '{nope}', roman: '{nope}' }], slots)).toThrow(/nope/);
});
