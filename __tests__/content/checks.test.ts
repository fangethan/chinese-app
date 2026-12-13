import { courseLines, meaningAgrees, sentenceCheckFailures } from '../../src/content/checks';

test('course lines: every word, phrase, conversation line and story line, each once', () => {
  const lines = courseLines('mandarin');
  expect(lines.find((l) => l.id === 'm2-u1-d2')).toEqual({ id: 'm2-u1-d2', text: '我想买这个', english: "I'd like to buy this." });
  const answer = lines.find((l) => /-q\d+-a1$/.test(l.id));
  expect(answer).toBeDefined();
  expect(answer!.english).toBeUndefined();
  expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  expect(lines.length).toBeGreaterThan(1500);
});


test('meaning agrees when the two Englishes share a content word', () => {
  expect(meaningAgrees('I want to buy this.', "I'd like to buy this.")).toBe(true);
  expect(meaningAgrees('Hello', 'Hello!')).toBe(true);
});

test('meaning disagrees when they share none (known-bad lines are flagged)', () => {
  expect(meaningAgrees('The Don River', "don't")).toBe(false);
  expect(meaningAgrees('It is very cold', 'hot')).toBe(false);
});

test('a dropped or added "not" always disagrees', () => {
  expect(meaningAgrees('I want to pay you', "I don't want to pay you")).toBe(false);
  expect(meaningAgrees("I don't want to pay you", 'I do not want to pay you.')).toBe(true);
});

describe('sentenceCheckFailures', () => {
  const lines = [
    { id: 'w', text: '茶', english: 'tea', word: true },
    { id: 's', text: '我想喝茶', english: "I'd like some tea" },
    { id: 'a', text: '喝茶' },
  ];
  const apple = { w: { text: '茶', apple: 'Tea' }, s: { text: '我想喝茶', apple: 'I want to drink tea' }, a: { text: '喝茶', apple: 'Drink tea' } };
  const review = { s: { text: '我想喝茶', verdict: 'ok' }, a: { text: '喝茶', verdict: 'ok' } };

  test('passes when every line is checked and agrees', () => {
    expect(sentenceCheckFailures(lines, apple, {}, review)).toEqual([]);
  });
  test('a line edited after it was checked fails (stale text)', () => {
    expect(sentenceCheckFailures([{ ...lines[1], text: '我想喝咖啡' }], apple, {}, review)).toEqual([
      expect.stringMatching(/^s: not back-translated/), expect.stringMatching(/^s: not reviewed/),
    ]);
  });
  test('a meaning mismatch fails unless a person wrote it or a ruling explains it', () => {
    const bad = { ...apple, s: { text: '我想喝茶', apple: 'The Don River' } };
    expect(sentenceCheckFailures(lines, bad, {}, review)).toEqual([expect.stringMatching(/^s: meaning differs/)]);
    expect(sentenceCheckFailures(lines, bad, { s: { text: '我想喝茶', tatoeba: 1, english: [] } }, review)).toEqual([]);
    expect(sentenceCheckFailures(lines, bad, {}, { ...review, s: { text: '我想喝茶', verdict: 'ruling: fine' } })).toEqual([]);
  });
  test('words need no review entry; answers and sentences do', () => {
    expect(sentenceCheckFailures(lines, apple, {}, { s: review.s })).toEqual([expect.stringMatching(/^a: not reviewed/)]);
  });
});
