import { getStages, getStory } from '../../src/content/course';
import { checkRomanisation } from '../../src/content/course/verify';
import type { Language } from '../../src/types';

const LATER = (['mandarin', 'cantonese'] as Language[]).flatMap((l) => [1, 2, 3, 4, 5, 6].map((n) => [l, n] as [Language, number]));
describe.each(LATER)('%s Stage %i stories', (lang, n) => {
  const stage = getStages(lang).find((s) => s.stage === n)!;
  const all = stage.stories.flatMap((s) => [...s.sentences, ...s.questions.flatMap((q) => [q.item, ...q.answers])]);

  test('two stories, each 5–8 sentences and 3–4 questions with at least 3 accepted answers', () => {
    expect(stage.stories).toHaveLength(2);
    for (const s of stage.stories) {
      expect(getStory(s.id)).toBe(s);
      expect(s.lang).toBe(lang);
      expect(s.sentences.length).toBeGreaterThanOrEqual(5);
      expect(s.sentences.length).toBeLessThanOrEqual(8);
      expect(s.questions.length).toBeGreaterThanOrEqual(3);
      for (const q of s.questions) {
        expect(q.answers.length).toBeGreaterThanOrEqual(3);
        expect(q.example.english).toBe(q.item.english); // the panel's prompt is the question in English
        expect(q.answers).toContain(q.example);
      }
    }
  });
  test('every sentence, question and answer is checkable and matches the dictionary', () => {
    for (const it of all) expect(it.text).toMatch(/^\p{Script=Han}{1,10}$/u);
    const problems = all.flatMap((a) => checkRomanisation(lang, { id: a.id, text: a.text, roman: a.syllables.map((x) => x.base + x.tone).join(' ') }));
    expect(problems).toEqual([]);
  });
  test('ids are unique', () => {
    const ids = all.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test('stages without stories have an empty list', () => {
  expect(getStages('mandarin')[0].stories).toEqual([]);
});
