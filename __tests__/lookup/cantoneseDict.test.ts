// Loads the Mandarin and Cantonese dictionaries.
jest.setTimeout(60000);
import { loadDictionary, lookupChinese, searchEnglish } from '../../src/lookup/dictionary';
import { cantoneseFor, jyutpingOf } from '../../src/lookup/cantonese';

beforeAll(async () => { await loadDictionary(); });

const canto = (mandarin: string) => cantoneseFor(lookupChinese(mandarin)[0]);

test('everyday words show what Cantonese speakers actually say', () => {
  expect(canto('什么')).toEqual({ text: '乜嘢', jyutping: 'mat1 je5', spoken: true });
  expect(canto('他')).toEqual({ text: '佢', jyutping: 'keoi5', spoken: true });
  expect(canto('吃')).toEqual({ text: '食', jyutping: 'sik6', spoken: true });
  expect(canto('看')).toMatchObject({ text: '睇', spoken: true });
  expect(canto('没有')).toMatchObject({ text: '冇', spoken: true });
  expect(canto('去冰')).toMatchObject({ text: '走冰', jyutping: 'zau2 bing1', spoken: true });
});

test('a word Cantonese shares with Mandarin is spoken too, when the Cantonese dictionary has it', () => {
  expect(cantoneseFor(searchEnglish('porridge')[0])).toEqual({ text: '粥', jyutping: 'zuk1', spoken: true });
});

test('a word the Cantonese lessons teach is spoken, unless they teach it as written style', () => {
  for (const word of ['茶', '朋友', '出租车', '沖涼']) expect(canto(word).spoken).toBe(true);
  expect(canto('因此')).toMatchObject({ text: '因此', spoken: false });
});

test('otherwise the written form, labelled as written', () => {
  expect(canto('图书馆')).toMatchObject({ text: '圖書館', spoken: false });
});

test('Cantonese-only words can be looked up in Chinese', () => {
  const e = lookupChinese('走冰')[0];
  expect(e.english.join('/')).toMatch(/without ice/);
});

test('readings come from CC-Canto where the guesser gets them wrong', () => {
  expect(jyutpingOf('便宜')).toBe('pin4 ji4');
});

test('"want to", "pay", "won\'t" and "can\'t" are said the Cantonese way', () => {
  expect(canto('想要')).toEqual({ text: '想', jyutping: 'soeng2', spoken: true });
  expect(canto('付钱')).toEqual({ text: '畀錢', jyutping: 'bei2 cin2', spoken: true });
  expect(canto('不会')).toEqual({ text: '唔會', jyutping: 'm4 wui5', spoken: true });
  expect(canto('不能')).toEqual({ text: '唔可以', jyutping: 'm4 ho2 ji5', spoken: true });
});
