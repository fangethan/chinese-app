// Loads the 10 MB dictionary: allow time when the whole suite runs in parallel.
jest.setTimeout(30000);
import * as fs from 'fs';
import * as path from 'path';
import { cardMeaning, loadDictionary, searchEnglish, lookupChinese, segment, toSimplified } from '../../src/lookup/dictionary';

beforeAll(async () => { await loadDictionary(); });

const first = (q: string) => searchEnglish(q)[0]?.simplified;

test('everyday words come first', () => {
  expect(first('chopsticks')).toBe('筷子');
  expect(first('what')).toBe('什么');
  expect(first('thank you')).toBe('谢谢');
  expect(first('hello')).toBe('你好');
  expect(searchEnglish('porridge').slice(0, 3).map((e) => e.simplified)).toContain('粥');
});

test.each([
  ['beer', '啤酒'], ['father', '爸爸'], ['fire', '火'], ['spicy', '辣'], ['house', '房子'],
  ['east', '东'], ['west', '西'], ['like', '喜欢'], ['this', '这'], ['all right', '好'],
  ['husband', '丈夫'], ['coke', '可乐'], ['burger', '汉堡'], ['fried rice', '炒饭'], ['ice cream', '冰淇淋'], ['apples', '苹果'], ['eggs', '鸡蛋'], ['shoes', '鞋'],
  ['when', '什么时候'], ['yes', '是的'], ['okay', '行'], ['sorry', '对不起'], ['bye', '再见'],
])('everyday word: "%s" → %s first', (q, want) => {
  expect(first(q)).toBe(want);
});

test('"old": 老 (people) or 旧 (things) first', () => {
  expect(['老', '旧']).toContain(first('old'));
});

test('a result has Simplified, Traditional, numbered pinyin and readable English', () => {
  const e = searchEnglish('porridge').find((x) => x.simplified === '粥')!;
  expect(e).toMatchObject({ simplified: '粥', traditional: '粥', pinyin: 'zhou1' });
  expect(e.english).toContain('porridge');
  expect(e.english.some((g) => g.startsWith('CL:'))).toBe(false);
});

test('case and spacing do not matter; nonsense finds nothing', () => {
  expect(searchEnglish('  Chopsticks ')[0]?.simplified).toBe('筷子');
  expect(searchEnglish('zzqxv')).toEqual([]);
});

test('Chinese lookup and longest-match breakdown (Simplified and Traditional)', () => {
  expect(lookupChinese('粥').some((e) => e.pinyin === 'zhou1')).toBe(true);
  expect(segment('我想喝粥').map((s) => s.word)).toEqual(['我', '想', '喝', '粥']);
  expect(segment('多謝你').map((s) => s.word)).toEqual(['多謝', '你']);
  expect(segment('A餐').map((s) => s.word)).toEqual(['A', '餐']);
});

test('breakdown prefers the everyday reading of a word', () => {
  expect(segment('我们走行不行').find((s) => s.word === '行')?.entry?.pinyin).toBe('xing2');
});

test('dictionary assets stay small enough to ship', () => {
  const dir = path.join(__dirname, '../../assets/dict');
  const total = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
  expect(total).toBeLessThan(15 * 1024 * 1024);
});

test('the dictionary data carries its licence notice (CC BY-SA 4.0, with the changes made)', () => {
  const notice = fs.readFileSync(path.join(__dirname, '../../assets/dict/LICENSE.md'), 'utf8');
  expect(notice).toMatch(/CC BY-SA 4\.0/);
  expect(notice).toMatch(/creativecommons\.org\/licenses\/by-sa\/4\.0/);
  expect(notice).toMatch(/Changes/);
});

test('"chicken" is the bird, not a word that only mentions it in brackets ("(chicken) egg")', () => {
  expect(['鸡', '鸡肉']).toContain(first('chicken'));
});

test('a word labelled as a slur or insult in any of its meanings never comes up in English search', () => {
  for (const q of ['taiwanese', 'japanese', 'chinese', 'foreigner']) {
    expect(searchEnglish(q).filter((e) => e.english.some((g) => /\((derog|offensive|vulgar)/i.test(g)))).toEqual([]);
  }
});

test('ordinary words that mean "offensive" or "vulgar" are still found', () => {
  expect(searchEnglish('offensive').map((e) => e.simplified)).toEqual(expect.arrayContaining(['攻势']));
  expect(searchEnglish('vulgar').length).toBeGreaterThan(0);
});

test('numbers in Chinese text are read out as Chinese numbers ("1个" → 一 yi1)', () => {
  const [one] = segment('1个海南鸡饭');
  expect(one.word).toBe('1');
  expect(one).toMatchObject({ number: true, entry: { simplified: '一', pinyin: 'yi1' } });
  expect(segment('25块')[0].entry).toMatchObject({ simplified: '二十五', pinyin: 'er4 shi2 wu3' });
});

test('a word card shows one short, plain meaning: measure words say so, labels and notes are dropped', () => {
  const first = (w: string) => cardMeaning(lookupChinese(w)[0]);
  expect(first('个')).toBe('measure word');
  expect(first('份')).toBe('measure word');
  expect(first('鸡汤')).toBe('chicken stock');
  expect(first('雞飯')).toBe('chicken rice'); // "[written and colloquial]" dropped
});

test('a word card never shows slang, internet, exclamation or sound-only meanings: no meaning rather than a wrong one', () => {
  expect(cardMeaning(lookupChinese('纳尼')[0])).toBeNull(); // only "(Internet slang) what?"
  expect(cardMeaning(lookupChinese('哈')[0])).toBeNull(); // "(interj.) ha!", "(onom.)", "(slang)", "(bound form)"
});

test('a translation mixing character styles is made all simplified, so its words are found (烏龙 → 乌龙, "oolong")', () => {
  expect(toSimplified('1个桃子烏龙奶茶')).toBe('1个桃子乌龙奶茶');
  expect(segment(toSimplified('1个桃子烏龙奶茶')).map((s) => s.word)).toContain('乌龙');
});

test('a word card picks the meaning matching what was typed, not just the first one listed', () => {
  const oolong = lookupChinese('乌龙')[0]; // "black dragon/unexpected mistake…/oolong (tea)/…"
  expect(cardMeaning(oolong, ['peach', 'oolong', 'milk', 'tea'])).toBe('oolong');
  expect(cardMeaning(oolong)).toBe('black dragon'); // nothing typed to go on: the first everyday meaning
  expect(cardMeaning(lookupChinese('个')[0], ['peach'])).toBe('measure word');
});

test('a word card says what the lessons say, not the dictionary’s first sense', () => {
  const card = (w: string, lang?: 'mandarin' | 'cantonese', typed?: string[]) => cardMeaning(lookupChinese(w)[0], typed, lang);
  expect(card('唔', 'cantonese')).toBe('not'); // first listed: "oh"
  expect(card('多少', 'mandarin')).toBe('how much'); // "number"
  expect(card('在', 'mandarin')).toBe('at, in'); // "to exist"
  expect(card('行', 'cantonese')).toBe('to walk');
  expect(card('行', 'mandarin')).toBe('capable');
  expect(card('去', 'mandarin', ['how', 'get'])).toBe('to go'); // not "to get rid of"
  expect(card('计程车')).toBe('taxi'); // "(Tw) taxi; cab"
});

test('a note in brackets never leaves a piece behind', () => {
  expect(cardMeaning(lookupChinese('琴日')[0])).toBe('yesterday'); // "(noun / adverb) yesterday"
  expect(lookupChinese('聽日')[0].english).toEqual(['(noun / adverb) tomorrow']);
  expect(cardMeaning(lookupChinese('的')[0], ['one'])).toBe('of'); // … or 新的[xin1 de5] "new one")
});

test('a word nobody is taught never cuts one that is', () => {
  expect(segment('我唔食豬肉').map((s) => s.word)).toEqual(['我', '唔', '食', '豬肉']); // 食豬 is rude slang
  expect(segment('我用手机拍照').map((s) => s.word)).toEqual(['我', '用', '手机', '拍照']); // not 用手 + 机
});

test('a typed-word match that has nothing left once its notes are dropped falls back to the everyday meaning', () => {
  const e = { simplified: '乌龙', traditional: '烏龍', pinyin: 'wu1 long2', english: ['[oolong]', 'black dragon'] };
  expect(cardMeaning(e, ['oolong'])).toBe('black dragon');
});

test('making a translation Simplified keeps 什么 and 怎么, and spaces between English words', () => {
  expect(toSimplified('这是什么？怎么走？')).toBe('这是什么？怎么走？');
  expect(toSimplified('這是什麼？乾杯！')).toBe('这是什么？干杯！');
  expect(toSimplified('我住在 New York')).toBe('我住在 New York');
});

test('吗 at the end of a question is the light "ma"', () => {
  expect(segment('远吗').map((s) => s.entry?.pinyin)).toEqual(['yuan3', 'ma5']);
});

test('"where" stays one word: 在 + 哪里, not 在哪 + 里 ("lining")', () => {
  expect(segment('洗手间在哪里').map((s) => s.word)).toEqual(['洗手间', '在', '哪里']);
  expect(segment('捷運站在哪裡').map((s) => s.word)).toEqual(['捷運', '站', '在', '哪裡']);
});
