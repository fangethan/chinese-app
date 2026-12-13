import { courseLines, meaningAgrees } from '../../src/content/checks';

test('meaning agrees when the two Englishes share a content word', () => {
  expect(meaningAgrees('I want to buy this.', "I'd like to buy this.")).toBe(true);
  expect(meaningAgrees('Hello', 'Hello!')).toBe(true);
});

test('meaning disagrees when they share none (known-bad lines are flagged)', () => {
  expect(meaningAgrees('The Don River', "don't")).toBe(false);
  expect(meaningAgrees('It is very cold', 'hot')).toBe(false);
});

test('course lines: every word, phrase, conversation line and story line, each once', () => {
  const lines = courseLines('mandarin');
  expect(lines.find((l) => l.id === 'm2-u1-d2')).toEqual({ id: 'm2-u1-d2', text: '我想买这个', english: "I'd like to buy this." });
  const answer = lines.find((l) => /-q\d+-a1$/.test(l.id));
  expect(answer).toBeDefined();
  expect(answer!.english).toBeUndefined();
  expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  expect(lines.length).toBeGreaterThan(1500);
});

test('a dropped or added "not" always disagrees', () => {
  expect(meaningAgrees('I want to pay you', "I don't want to pay you")).toBe(false);
  expect(meaningAgrees("I don't want to pay you", 'I do not want to pay you.')).toBe(true);
});
