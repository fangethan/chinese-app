import { getStages } from '../../src/content/course';
import { checkRomanisation } from '../../src/content/course/verify';
import type { Language } from '../../src/types';

const LATER = (['mandarin', 'cantonese'] as Language[]).flatMap((l) => [1, 2, 3, 4, 5, 6].map((n) => [l, n] as [Language, number]));
describe.each(LATER)('%s Stage %i Answer it your way lines', (lang, n) => {
  const stage = getStages(lang).find((s) => s.stage === n)!;
  const open = stage.units.flatMap((u) => u.dialogue.filter((l) => l.answers));

  test('has open lines in at least 7 units', () => {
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

describe('natural answers are accepted', () => {
  const { matchAnswer } = jest.requireActual('../../src/lessons/openAnswer');
  const { getCourseItem, getStory } = jest.requireActual('../../src/content/course');
  const line = (lang: Language, id: string) =>
    getStages(lang).flatMap((s) => s.units.flatMap((u) => u.dialogue)).find((l) => l.item.id === id)!;
  test.each([
    ['mandarin', 'm1-u1-d4', ['我还好', '不错', '我很好你呢', '还不错']],
    ['mandarin', 'm1-u6-d2', ['我有', '我没有', '我有三个哥哥', '我有2个哥哥']],
    ['mandarin', 'm1-u6-d4', ['我有', '我有三个姐姐']],
    ['mandarin', 'm1-u13-d4', ['不太喜欢', '我不太喜欢']],
    ['cantonese', 'c1-u1-d4', ['好好多謝', '幾好呀', '麻麻哋']],
    ['cantonese', 'c1-u6-d2', ['有呀', '我有', '我冇', '我有三個哥哥', '我有2個哥哥']],
    ['cantonese', 'c1-u6-d4', ['有呀', '我有三個家姐']],
    ['cantonese', 'c1-u13-d4', ['唔係好鍾意', '我中意']],
  ] as [Language, string, string[]][])('%s %s', (lang, id, said) => {
    const answers = line(lang, id).answers!;
    for (const s of said) expect([s, matchAnswer(s, answers).kind]).toEqual([s, 'match']);
  });
  test('请问洗手间在哪里 is graded as said: qǐng wèn xí shǒujiān zài ná li', () => {
    const a = line('mandarin', 'm1-u12-d1').answers!.find((x) => x.text === '请问洗手间在哪里')!;
    expect(a.spoken.map((s) => s.tone)).toEqual([3, 4, 2, 3, 1, 4, 2, 5]);
    expect(getCourseItem('m1-u12-d1')).toBeTruthy();
  });
  test('the Mandarin stories agree: Wang Ming orders tea, not coffee (he doesn’t like coffee)', () => {
    const s2 = getStory('m1-s2')!;
    expect(s2.sentences.map((x: { text: string }) => x.text)).toContain('王明要一杯茶');
    expect(s2.questions[1].answers.map((x: { text: string }) => x.text)).toContain('他要一杯茶');
  });
});
