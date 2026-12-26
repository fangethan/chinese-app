import { getScenarios, getStages, getUnit, getCourseItem } from '../../src/content/course';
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
  test('an English prompt has only one right answer: Recall it and Daily review show nothing else', () => {
    const answers = new Map<string, Set<string>>();
    for (const u of [...stages.flatMap((s) => s.units), ...getScenarios(lang)]) {
      for (const it of [...u.items, ...u.phrases, ...u.dialogue.filter((l) => l.speaker === 'you' && !l.answers).map((l) => l.item)]) {
        const prompt = it.english.toLowerCase().replace(/[.!?]/g, '');
        answers.set(prompt, (answers.get(prompt) ?? new Set()).add(it.text));
      }
    }
    expect([...answers].filter(([, texts]) => texts.size > 1).map(([prompt, texts]) => `${prompt}: ${[...texts].join(' ')}`)).toEqual([]);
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
  test('唔好客氣 "don\'t be shy" is m4 hou2, though the guesser reads 好客 "hospitable" (hou3) inside it', () => {
    expect(checkRomanisation('cantonese', { id: 'x', text: '唔好客氣', roman: 'm4 hou2 haak3 hei3' })).toEqual([]);
  });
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
    expect(checkRomanisation('cantonese', { id: 'x', text: '我訂咗房', roman: 'ngo5 deng6 zo2 fong2' })).toEqual([]);
    expect(checkRomanisation('cantonese', { id: 'x', text: '轉左', roman: 'zyun3 zo2' })).toEqual([]);
  });
  test('word-level readings apply only inside those words (位 is wai2 in 幾位, not in 位置)', () => {
    expect(checkRomanisation('cantonese', { id: 'x', text: '幾位', roman: 'gei2 wai2' })).toEqual([]);
    expect(checkRomanisation('cantonese', { id: 'x', text: '位置', roman: 'wai2 zi3' })).toHaveLength(1);
    expect(checkRomanisation('cantonese', { id: 'x', text: '房間', roman: 'fong2 gaan1' })).toHaveLength(1);
    expect(checkRomanisation('mandarin', { id: 'x', text: '有空', roman: 'you3 kong4' })).toEqual([]);
    expect(checkRomanisation('mandarin', { id: 'x', text: '空气', roman: 'kong4 qi4' })).toHaveLength(1);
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

const TITLES: Record<number, string> = { 1: 'Survival', 2: 'Everyday', 3: 'Conversational', 4: 'Independent', 5: 'Fluent', 6: 'Advanced' };
const LATER = LANGS.flatMap((l) => [1, 2, 3, 4, 5, 6].map((n) => [l, n] as [Language, number]));

describe.each(LATER)('%s Stage %i', (lang, n) => {
  const stage = getStages(lang).find((s) => s.stage === n)!;
  const spoken = () => stage.units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.map((l) => l.item)]);
  test('has 15 units in order', () => {
    expect(stage.title).toBe(TITLES[n]);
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
  test('the stage test ends with one conversation’s guided lines (3–5)', () => {
    expect(stage.testLines.length).toBeGreaterThanOrEqual(3);
    expect(stage.testLines.length).toBeLessThanOrEqual(5);
    const unit = stage.units.find((u) => u.dialogue.some((l) => l.item.id === stage.testLines[0]))!;
    for (const id of stage.testLines) {
      const line = unit.dialogue.find((l) => l.item.id === id);
      expect(line?.speaker).toBe('you');
      expect(line?.answers).toBeUndefined();
    }
  });
  test('no 廿 and no numbers of 100 or more (the recognizer writes those as digits)', () => {
    for (const it of spoken()) expect(it.text).not.toMatch(/[廿百千万萬]/);
  });
});

describe.each(LANGS)('%s: Use it only asks for what was taught', (lang) => {
  test('every character in a "you" line appeared earlier (items, phrases or conversation)', () => {
    const FREE = new Set([...'的呀啊吗嗎了喇啦王明']); // particles and the persona's name
    const taught = new Set<string>();
    const add = (text: string) => [...text].forEach((c) => taught.add(c));
    const problems: string[] = [];
    for (const s of getStages(lang)) {
      for (const u of s.units) {
        [...u.items, ...u.phrases].forEach((i) => add(i.text));
        for (const l of u.dialogue) {
          if (l.speaker === 'you') {
            const missing = [...l.item.text].filter((c) => !taught.has(c) && !FREE.has(c));
            if (missing.length) problems.push(`${l.item.id} ${l.item.text}: ${missing.join('')}`);
          }
          add(l.item.text);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

test('graded tones match how natives say these lines', () => {
  const tones = (id: string) => getCourseItem(id)!.spoken.map((s) => s.tone);
  expect(tones('m1-u14-d2')).toEqual([2, 3, 3, 4, 2, 2]); // 你好，我叫王明: pause after 你好
  expect(tones('m1-u11-d4')).toEqual([2, 4, 1, 4]); // 十月一号: yī in a date
  expect(tones('m1-u12-2')).toEqual([2, 5]); // 哪里 ná li
});

test('Cantonese writes "give" and the passive with the standard 畀, never the texting shortcut 俾', () => {
  const lines = getStages('cantonese').flatMap((s) => [
    ...s.units.flatMap((u) => [...u.items, ...u.phrases, ...u.dialogue.flatMap((l) => [l.item, ...(l.answers ?? [])])]),
    ...s.stories.flatMap((st) => [...st.sentences, ...st.questions.flatMap((q) => [q.item, ...q.answers])]),
  ]);
  expect(lines.filter((l) => l.text.includes('俾')).map((l) => l.id)).toEqual([]);
});

test('"Is the flat far from the MTR?" is in Cantonese word order (離…遠唔遠)', () => {
  const q = getStages('cantonese')[3].stories.flatMap((s) => s.questions).find((x) => x.item.english === 'Is the flat far from the MTR?');
  expect(q!.item.text).toBe('間屋離地鐵站遠唔遠');
});
