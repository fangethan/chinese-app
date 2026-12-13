import { courseLines } from '../../src/content/checks';

test('course lines: every word, phrase, conversation line and story line, each once', () => {
  const lines = courseLines('mandarin');
  expect(lines.find((l) => l.id === 'm2-u1-d2')).toEqual({ id: 'm2-u1-d2', text: '我想买这个', english: "I'd like to buy this." });
  const answer = lines.find((l) => /-q\d+-a1$/.test(l.id));
  expect(answer).toBeDefined();
  expect(answer!.english).toBeUndefined();
  expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  expect(lines.length).toBeGreaterThan(1500);
});

