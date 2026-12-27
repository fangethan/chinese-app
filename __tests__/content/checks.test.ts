import { courseLines, dictionaryAgrees, meaningAgrees, notDictionaryWords, sameAsMandarin, sentenceCheckFailures } from '../../src/content/checks';
import { loadDictionary } from '../../src/lookup/dictionary';

const never = () => false;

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

test('trimming word endings never makes two different short words match', () => {
  expect(meaningAgrees('It is new', 'the news')).toBe(false);
  expect(meaningAgrees('Take the bus', 'bu')).toBe(false);
  expect(meaningAgrees('A few things', 'thing')).toBe(true);
  expect(meaningAgrees('Good evening', 'even')).toBe(false);
  expect(meaningAgrees('She makes tea', 'make tea')).toBe(true);
  expect(meaningAgrees('I like movies', 'movie')).toBe(true);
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
  const tencent = { w: { text: '茶', tencent: 'Tea' }, s: { text: '我想喝茶', tencent: 'I want to drink tea' } };
  const review = { s: { text: '我想喝茶', verdict: 'ok' }, a: { text: '喝茶', verdict: 'ok' } };

  test('passes when every line is checked and agrees', () => {
    expect(sentenceCheckFailures(lines, tencent, {}, review, never)).toEqual([]);
  });
  test('a line edited after it was checked fails (stale text)', () => {
    expect(sentenceCheckFailures([{ ...lines[1], text: '我想喝咖啡' }], tencent, {}, review, never)).toEqual([
      expect.stringMatching(/^s: not back-translated/), expect.stringMatching(/^s: not reviewed/),
    ]);
  });
  test('a meaning mismatch fails unless a person wrote it or a ruling explains it', () => {
    const bad = { ...tencent, s: { text: '我想喝茶', tencent: 'The Don River' } };
    expect(sentenceCheckFailures(lines, bad, {}, review, never)).toEqual([expect.stringMatching(/^s: meaning differs/)]);
    expect(sentenceCheckFailures(lines, bad, { s: { text: '我想喝茶', tatoeba: 1, english: [] } }, review, never)).toEqual([]);
    expect(sentenceCheckFailures(lines, bad, {}, { ...review, s: { text: '我想喝茶', verdict: 'ruling: fine' } }, never)).toEqual([]);
    expect(sentenceCheckFailures(lines, bad, {}, review, (l) => l.id === 's')).toEqual([]);
  });
  test('an open turn is reviewed but not compared: its English says what to do, not what the line means', () => {
    const open = courseLines('mandarin').find((l) => l.id === 'm1-u9-d2')!;
    expect(open.english).toBe("Say what you'd like to eat.");
    expect(sentenceCheckFailures([open], {}, {}, { [open.id]: { text: open.text, verdict: 'ok' } }, never)).toEqual([]);
    expect(sentenceCheckFailures([open], {}, {}, {}, never)).toEqual([expect.stringMatching(/not reviewed/)]);
  });
  test('words need no review entry; answers and sentences do', () => {
    expect(sentenceCheckFailures(lines, tencent, {}, { s: review.s }, never)).toEqual([expect.stringMatching(/^a: not reviewed/)]);
  });
});

describe('dictionary and register checks (CC-CEDICT, CC-Canto)', () => {
  beforeAll(() => loadDictionary(), 30000);

  test('a vocabulary item must be made of dictionary words (catches a wrong character)', () => {
    const lines = [
      { id: 'ok', text: '喝水', english: 'drink water', word: true }, // 喝 + 水
      { id: 'canto', text: '乜嘢', english: 'what', word: true }, // a CC-Canto word
      { id: 'typo', text: '喝乣', english: 'drink water', word: true }, // 乣: in neither dictionary
      { id: 'sentence', text: '喝乣', english: 'drink water' }, // only vocabulary is checked here
    ];
    expect(notDictionaryWords(lines)).toEqual(['typo: 喝乣 is not made of dictionary words (乣)']);
  });

  test('the dictionary meaning can confirm a word', () => {
    expect(dictionaryAgrees({ id: 'x', text: '茶', english: 'tea', word: true })).toBe(true);
    expect(dictionaryAgrees({ id: 'x', text: '茶', english: 'coffee', word: true })).toBe(false);
  });

  test('a Cantonese line identical to its Mandarin line is flagged for a register ruling', () => {
    const m = [{ id: 'm2-u1-d2', text: '我想买这个', english: '' }, { id: 'm2-u1-d3', text: '三十块', english: '' }];
    const c = [{ id: 'c2-u1-d2', text: '我想買呢個', english: '' }, { id: 'c2-u1-d3', text: '三十塊', english: '' }];
    expect(sameAsMandarin(m, c)).toEqual(['c2-u1-d3']);
  });
});
