// Loads the 10 MB dictionary.
jest.setTimeout(30000);
import { loadDictionary } from '../../src/lookup/dictionary';
import { breakDownEnglish, didYouMean, meaningWords, properCase, suggestSpelling } from '../../src/lookup/englishBreakdown';

beforeAll(async () => { await loadDictionary(); });

const summary = (s: string) => breakDownEnglish(s).map((p) => `${p.english}=${p.entry?.simplified ?? '?'}${p.suggested ? '(suggested)' : ''}`);

test('an order in plain English becomes its key phrases, each with Chinese', () => {
  const parts = summary('May I get a molly tea peach ooling less ice less sugar');
  expect(parts).toEqual(expect.arrayContaining([
    'may i get=我要', 'oolong=乌龙(suggested)', 'less ice=少冰', 'less sugar=少糖',
  ]));
  expect(parts.find((p) => p.startsWith('peach='))).toMatch(/=桃/);
  expect(parts).toContain('molly=?'); // a name it doesn't know is kept as typed, not "corrected"
  expect(suggestSpelling('molly')).toBeNull();
  expect(parts.some((p) => /^(a|the)=/.test(p))).toBe(false); // little words dropped
});

test('multi-word dictionary phrases win over their single words', () => {
  expect(summary('two milk tea please')).toEqual(expect.arrayContaining(['milk tea=奶茶']));
  expect(summary('two milk tea please')).not.toEqual(expect.arrayContaining(['milk=牛奶']));
});

test('spelling suggestions prefer a close word of the same shape', () => {
  expect(suggestSpelling('ooling')).toBe('oolong');
  expect(suggestSpelling('chiken')).toBe('chicken');
  expect(suggestSpelling('xqzv')).toBeNull();
});

test('"pls" is treated like please (skipped), not as an unknown word', () => {
  expect(summary('two milk tea pls').some((p) => p.startsWith('pls'))).toBe(false);
});

test('a contraction typed with the iPhone\'s curly apostrophe stays one word: "don’t" is 不, not "don" + "t"', () => {
  const parts = summary('I don’t want to pay you');
  expect(parts).toEqual(expect.arrayContaining(["don't=不", 'want to=想要', 'pay=付钱', 'you=你']));
  expect(parts.some((x) => /^(don|t)=/.test(x))).toBe(false);
});

test('a word two letters from a dictionary word is left as typed, never "corrected" into it (Hainanese is not Taiwanese)', () => {
  const parts = summary('1 Hainanese chicken rice');
  expect(parts[0]).toBe('hainanese=?');
  expect(parts.some((p) => p.includes('(suggested)'))).toBe(false);
  expect(summary('restarant')).toEqual(['restaurant=餐厅(suggested)']);
});

test('words only in the Cantonese dictionary count as real words: "Hainanese" is never "corrected"', () => {
  expect(suggestSpelling('hainanese', 3)).toBeNull();
});

test('"Did you mean" fixes a misspelling, keeping the rest of what was typed', () => {
  expect(didYouMean('1 Hanaineese chicken rice')).toBe('1 Hainanese chicken rice');
  expect(didYouMean('I want a resturant')).toBe('I want a restaurant');
});

test('no "Did you mean" when everything is spelled right, or for short names and brands', () => {
  expect(didYouMean('1 Hainanese chicken rice')).toBeNull();
  expect(didYouMean('May I get a molly tea')).toBeNull();
});

test('names the dictionary always capitalises are capitalised for the translator ("hainanese" → "Hainanese")', () => {
  expect(properCase('1 hainanese chicken rice')).toBe('1 Hainanese chicken rice');
  expect(properCase('japanese food in beijing')).toBe('Japanese food in Beijing');
  expect(properCase('I want chicken rice')).toBe('I want chicken rice'); // ordinary words stay as typed
});

test('"Did you mean" suggests a name with its capital, even when typed in lowercase', () => {
  expect(didYouMean('1 hanaineese chicken rice')).toBe('1 Hainanese chicken rice');
});

test('the words a card may match are the meaningful ones typed: no filler like "the", "with", "please"', () => {
  expect(meaningWords('1 chicken with the rice please')).toEqual(['chicken', 'rice']);
  expect(meaningWords('1 Peach Oolong Milk Tea')).toEqual(['peach', 'oolong', 'milk', 'tea']);
  expect(meaningWords("I'd like your best tea")).toEqual(['best', 'tea']); // 同 "and" isn't "like", nor 高 "tall" "your"
});

test.each([
  ["I'm lost. Where is this place", '我 迷路 在哪里 这里'],
  ['I’m allergic to peanuts', '我 过敏 花生'],
  ['how do I get to the train station', '怎么 我 到 火车站'],
  ['my passport was stolen', '护照 偷'],
  ["let's go to the beach", '走吧 海滩'],
  ['what does this word mean', '什么 这 词 意思'],
  ["the wifi isn't working", '无线网络 坏了'],
  ['how far is the airport', '多远 机场'],
])('"%s" becomes the words people use for it', (english, chinese) => {
  expect(breakDownEnglish(english).map((p) => p.entry?.simplified).join(' ')).toBe(chinese);
});

test('"do" and "have" that only ask a question or say when are left out; as the verb they stay', () => {
  expect(summary('do you know')).toEqual(['you=你', 'know=知道']);
  expect(summary('how long have you waited')).toEqual(['how long=多久', 'you=你', 'waited=等']);
  expect(summary('I can do it')).toContain('do=做');
  expect(summary('do you have a map')).toContain('have=有');
});

test('"so" is 很 before what something is like, 所以 before what someone did', () => {
  expect(summary("I'm so tired")).toContain('so=很');
  expect(summary('so I left')).toContain('so=所以');
});

test('a dictionary phrase that only adds a little word is not taken: "for work" is not "(paid) for work"', () => {
  expect(summary('I am here for work')).toEqual(['i=我', 'here=这里', 'work=工作']);
});

test('no "Did you mean" for everyday words no dictionary meaning uses', () => {
  expect(didYouMean('I forgot my favourite jumper')).toBeNull();
});
