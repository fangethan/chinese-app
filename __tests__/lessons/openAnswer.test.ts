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

test('an answer heard as same-sounding characters still matches; the exact answer wins over a same-sounding one', () => {
  expect(matchAnswer('我是没国人', answers)).toEqual({ kind: 'match', item: answers[0] });
  const trade = expandAnswers('mandarin', 'T', [{ text: '我要买', roman: 'wo3 yao4 mai3' }, { text: '我要卖', roman: 'wo3 yao4 mai4' }], {});
  expect(matchAnswer('我要卖', trade)).toEqual({ kind: 'match', item: trade[1] });
});

test('a near miss of a listed answer is an attempt at it (graded, and fails)', () => {
  expect(matchAnswer('我是飞国人', answers)).toEqual({ kind: 'attempt', item: answers[0] });
});

test('a near miss is at most one character off, on answers of 3+ characters (no meaning-reversing guesses)', () => {
  const yesNo = expandAnswers('mandarin', 'Y', [{ text: '有', roman: 'you3' }, { text: '没有', roman: 'mei2 you3' }], {});
  expect(matchAnswer('我有', yesNo).kind).toBe('none'); // not "没有"
  expect(matchAnswer('我是印度人', answers).kind).toBe('none'); // two characters off: not "我是美国人"
  expect(matchAnswer('我是飞国人', answers)).toEqual({ kind: 'attempt', item: answers[0] });
});

test('a close sound will do, as in the lessons (native 走辣 is heard as 走啦), but not a different word', () => {
  const chilli = expandAnswers('cantonese', 'C', [{ text: '要辣', roman: 'jiu3 laat6' }, { text: '走辣', roman: 'zau2 laat6' }], {});
  expect(matchAnswer('走啦', chilli)).toEqual({ kind: 'attempt', item: chilli[1] });
  const trip = expandAnswers('cantonese', 'H', [{ text: '係呀', roman: 'hai6 aa3' }, { text: '我哋嚟旅行', roman: 'ngo5 dei6 lai4 leoi5 hang4' }], {});
  expect(matchAnswer('我哋嚟女肯', trip)).toEqual({ kind: 'match', item: trip[1] }); // n and l are one sound in Cantonese
  expect(matchAnswer('我哋唔嚟旅行', trip).kind).toBe('none'); // an extra word can turn the meaning around
  expect(matchAnswer('走咗', chilli).kind).toBe('none');
});

test('anything else is not an answer the app can check, with the closest one to show', () => {
  const r = matchAnswer('我喜欢喝茶', answers);
  expect(r.kind).toBe('none');
  expect(matchAnswer('', answers).kind).toBe('none');
});

test('unknown slot names are a content error', () => {
  expect(() => expandAnswers('mandarin', 'L', [{ text: '{nope}', roman: '{nope}' }], slots)).toThrow(/nope/);
});

test('a pattern can give its spoken tones (哪里 is ná li), with slot words filled in', () => {
  const places = { place: [{ id: 'p', text: '酒店', roman: 'jiu3 dian4', english: 'hotel' }] };
  const [a] = expandAnswers('mandarin', 'W', [
    { text: '{place}在哪里', roman: '{place} zai4 na3 li5', spoken: '{place} zai4 na2 li5' },
  ], places);
  expect(a.text).toBe('酒店在哪里');
  expect(a.spoken.map((s) => s.tone)).toEqual([3, 4, 4, 2, 5]);
});

test('a slot word can carry its own spoken tones (洗手间 is xí shǒujiān)', () => {
  const places = { place: [{ id: 'p', text: '洗手间', roman: 'xi3 shou3 jian1', spoken: 'xi2 shou3 jian1', english: 'toilet' }] };
  const [a] = expandAnswers('mandarin', 'W', [
    { text: '{place}在哪里', roman: '{place} zai4 na3 li5', spoken: '{place} zai4 na2 li5' },
  ], places);
  expect(a.spoken.map((s) => s.tone)).toEqual([2, 3, 1, 4, 2, 5]);
});
