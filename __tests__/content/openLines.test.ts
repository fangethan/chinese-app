import { getStages } from '../../src/content/course';
import { checkRomanisation } from '../../src/content/course/verify';
import type { Language } from '../../src/types';

describe.each(['mandarin', 'cantonese'] as Language[])('%s Answer it your way lines', (lang) => {
  const stage = getStages(lang).find((s) => s.stage === 1)!;
  const open = stage.units.flatMap((u) => u.dialogue.filter((l) => l.answers));

  test('Stage 1 has open lines in at least 7 units', () => {
    expect(new Set(stage.units.filter((u) => u.dialogue.some((l) => l.answers)).map((u) => u.id)).size).toBeGreaterThanOrEqual(7);
  });
  test('only "you" lines are open, and each example is one of its answers', () => {
    for (const l of open) {
      expect(l.speaker).toBe('you');
      expect(l.answers!.map((a) => a.text)).toContain(l.item.text);
      expect(l.answers!.length).toBeGreaterThanOrEqual(3);
    }
  });
  test('every accepted answer is checkable: Chinese characters only, at most 10, reading matches the dictionary', () => {
    const answers = open.flatMap((l) => l.answers!);
    for (const a of answers) expect(a.text).toMatch(/^\p{Script=Han}{1,10}$/u);
    const problems = answers.flatMap((a) => checkRomanisation(lang, { id: a.id, text: a.text, roman: a.syllables.map((x) => x.base + x.tone).join(' ') }));
    expect(problems).toEqual([]);
  });
  test('stage test lines stay guided', () => {
    for (const id of stage.testLines) {
      const line = stage.units.flatMap((u) => u.dialogue).find((l) => l.item.id === id)!;
      expect(line.answers).toBeUndefined();
    }
  });
});
