import { getStages, getUnit, getCourseItem } from '../../src/content/course';
import { checkRomanisation } from '../../src/content/course/verify';
import { getPracticeItems } from '../../src/content/practice';
import type { Language } from '../../src/types';

const LANGS: Language[] = ['mandarin', 'cantonese'];

describe.each(LANGS)('%s course', (lang) => {
  const stages = getStages(lang);
  test('has Stage 0 with units in order', () => {
    expect(stages[0].stage).toBe(0);
    expect(stages[0].units.length).toBeGreaterThan(0);
    stages[0].units.forEach((u, i) => {
      expect(u.index).toBe(i);
      expect(u.lang).toBe(lang);
      expect(getUnit(u.id)).toBe(u);
    });
  });
  test('each unit teaches 4–8 items, each with English', () => {
    for (const s of stages) for (const u of s.units) {
      expect(u.items.length).toBeGreaterThanOrEqual(4);
      expect(u.items.length).toBeLessThanOrEqual(8);
      u.items.forEach((it) => expect(it.english.length).toBeGreaterThan(0));
    }
  });
  test('every romanisation matches the dictionary', () => {
    const problems = stages.flatMap((s) => s.units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)]))
      .flatMap((it) => checkRomanisation(lang, { id: it.id, text: it.text, roman: it.syllables.map((x) => x.base + x.tone).join(' ') }));
    expect(problems).toEqual([]);
  });
});

test('unit and item ids are unique across course and practice list', () => {
  const units = LANGS.flatMap((l) => getStages(l).flatMap((s) => s.units));
  const unitIds = units.map((u) => u.id);
  expect(new Set(unitIds).size).toBe(unitIds.length);
  const itemIds = [
    ...units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)].map((i) => i.id)),
    ...LANGS.flatMap((l) => getPracticeItems(l).map((i) => i.id)),
  ];
  expect(new Set(itemIds).size).toBe(itemIds.length);
});

test('course items can be looked up, as can practice items', () => {
  const first = getStages('mandarin')[0].units[0].items[0];
  expect(getCourseItem(first.id)).toBe(first);
  expect(getCourseItem('m-ma1')?.text).toBe('妈');
});

describe('checkRomanisation', () => {
  test('reports a wrong Mandarin tone with the expected reading', () => {
    expect(checkRomanisation('mandarin', { id: 'x', text: '妈', roman: 'ma3' })).toEqual([
      expect.objectContaining({ id: 'x', expected: 'ma1', actual: 'ma3' }),
    ]);
  });
  test('Mandarin compares dictionary tones (no sandhi) and treats neutral as 5 and ü/v alike', () => {
    expect(checkRomanisation('mandarin', { id: 'x', text: '一个', roman: 'yi1 ge4' })).toEqual([]);
    expect(checkRomanisation('mandarin', { id: 'x', text: '谢谢', roman: 'xie4 xie5' })).toEqual([]);
    expect(checkRomanisation('mandarin', { id: 'x', text: '女', roman: 'nv3' })).toEqual([]);
  });
  test('neutral tone allowed only after the first syllable', () => {
    expect(checkRomanisation('mandarin', { id: 'x', text: '谢谢', roman: 'xie5 xie4' })).toHaveLength(1);
    expect(checkRomanisation('mandarin', { id: 'x', text: '谢谢', roman: 'xie4 xie3' })).toHaveLength(1);
  });
  test('accepts documented everyday variants (谁 shéi) but not other tones', () => {
    expect(checkRomanisation('mandarin', { id: 'x', text: '他是谁', roman: 'ta1 shi4 shei2' })).toEqual([]);
    expect(checkRomanisation('mandarin', { id: 'x', text: '谁', roman: 'shui2' })).toEqual([]);
    expect(checkRomanisation('mandarin', { id: 'x', text: '谁', roman: 'shei3' })).toHaveLength(1);
    expect(checkRomanisation('cantonese', { id: 'x', text: '你好嗎', roman: 'nei5 hou2 maa3' })).toEqual([]);
    expect(checkRomanisation('cantonese', { id: 'x', text: '呢度', roman: 'ni1 dou6' })).toEqual([]);
  });
  test('reports a wrong Cantonese reading', () => {
    expect(checkRomanisation('cantonese', { id: 'x', text: '十', roman: 'sap1' })).toEqual([
      expect.objectContaining({ expected: 'sap6' }),
    ]);
    expect(checkRomanisation('cantonese', { id: 'x', text: '你好', roman: 'nei5 hou2' })).toEqual([]);
  });
});

describe('dialogues and stage test lines', () => {
  const { buildStage } = jest.requireActual('../../src/content/course');
  test('a raw dialogue becomes lines with speakers', () => {
    const stage = buildStage('mandarin', {
      stage: 9, title: 'x', test: ['z-d2'],
      units: [{
        id: 'z-u1', title: 't', goal: 'g', items: [{ id: 'z-1', text: '好', roman: 'hao3', english: 'good' }],
        dialogue: [
          { id: 'z-d1', speaker: 'them', text: '你好', roman: 'ni3 hao3', english: 'hello' },
          { id: 'z-d2', speaker: 'you', text: '你好', roman: 'ni3 hao3', english: 'hello' },
        ],
      }],
    });
    expect(stage.units[0].dialogue.map((l: { speaker: string }) => l.speaker)).toEqual(['them', 'you']);
    expect(stage.units[0].dialogue[1].item.text).toBe('你好');
    expect(stage.testLines).toEqual(['z-d2']);
  });
  test.each(LANGS)('%s: every stage test line is a "you" line of that stage', (lang) => {
    for (const s of getStages(lang)) {
      const you = s.units.flatMap((u) => u.dialogue.filter((l) => l.speaker === 'you').map((l) => l.item.id));
      for (const id of s.testLines) expect(you).toContain(id);
    }
  });
});

describe.each(LANGS)('%s Stage 1 · Survival', (lang) => {
  const stage = getStages(lang).find((s) => s.stage === 1)!;
  const spoken = () => stage.units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)]);
  test('has 15 units in order', () => {
    expect(stage.title).toBe('Survival');
    expect(stage.units).toHaveLength(15);
    stage.units.forEach((u, i) => expect(u.index).toBe(i));
  });
  test('every spoken text is Chinese characters only, at most 10, so it can be checked character by character', () => {
    for (const it of spoken()) {
      expect(it.text).toMatch(/^\p{Script=Han}{1,10}$/u);
    }
  });
  test('every unit has a conversation with at least one line for you', () => {
    for (const u of stage.units) expect(u.dialogue.some((l) => l.speaker === 'you')).toBe(true);
  });
  test('the stage test ends with introducing yourself (4 lines)', () => {
    expect(stage.testLines).toHaveLength(4);
  });
  test('no 廿 and no numbers of 100 or more (the recognizer writes those as digits)', () => {
    for (const it of spoken()) expect(it.text).not.toMatch(/[廿百千万萬]/);
  });
});
