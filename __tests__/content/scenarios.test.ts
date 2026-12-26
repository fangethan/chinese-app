import { getScenarios, getUnit } from '../../src/content/course';
import { checkRomanisation } from '../../src/content/course/verify';
import { courseLines } from '../../src/content/checks';
import type { Language } from '../../src/types';

describe.each(['mandarin', 'cantonese'] as Language[])('%s scenarios', (lang) => {
  const scenarios = getScenarios(lang);

  test('Restaurant, Taxi and Family dinner: conversations only, 12–17 lines each', () => {
    expect(scenarios.map((s) => s.title)).toEqual(['Restaurant', 'Taxi', 'Family dinner']);
    for (const s of scenarios) {
      expect(s.items).toHaveLength(0);
      expect(s.dialogue.length).toBeGreaterThanOrEqual(12);
      expect(s.dialogue.length).toBeLessThanOrEqual(17);
      expect(getUnit(s.id)).toBe(s);
    }
  });

  test('each needs real lessons of the same language', () => {
    for (const s of scenarios) {
      expect(s.requires!.length).toBeGreaterThan(0);
      for (const id of s.requires!) expect(getUnit(id)?.lang).toBe(lang);
    }
  });

  test('every line and accepted answer has the dictionary reading', () => {
    const problems = scenarios.flatMap((s) => s.dialogue.flatMap((l) => [l.item, ...(l.answers ?? [])]))
      .flatMap((i) => checkRomanisation(lang, { id: i.id, text: i.text, roman: i.syllables.map((x) => x.base + x.tone).join(' ') }));
    expect(problems).toEqual([]);
  });

  test('each example is one of its accepted answers', () => {
    for (const s of scenarios) for (const l of s.dialogue) if (l.answers) expect(l.answers.map((a) => a.text)).toContain(l.item.text);
  });

  test('the sentence checks cover them', () => {
    expect(courseLines(lang).some((l) => l.id === `${scenarios[0].id}-d1`)).toBe(true);
  });
});
