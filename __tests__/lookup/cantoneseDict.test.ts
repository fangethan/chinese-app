// Loads the Mandarin and Cantonese dictionaries.
jest.setTimeout(60000);
import * as fs from 'fs';
import { loadDictionary, lookupChinese, searchEnglish, segment } from '../../src/lookup/dictionary';
import { cantoneseFor, jyutpingInSentence, jyutpingOf } from '../../src/lookup/cantonese';
import { CANTONESE_WORDS } from '../../src/lookup/cantoneseWords';
import { lessonUnits } from '../../src/lookup/taught';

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

test.each([
  ['中文', 'zung1 man2'], ['姐姐', 'ze4 ze1'], ['燒賣', 'siu1 maai2'], ['郵局', 'jau4 guk2'], ['玩', 'waan2'], ['說', 'syut3'], ['袋', 'doi2'],
])('%s is read as people say it, not only as dictionaries write it', (word, said) => {
  expect(jyutpingOf(word)).toBe(said);
});

test('readings come from CC-Canto where the guesser gets them wrong', () => {
  expect(jyutpingOf('便宜')).toBe('pin4 ji4');
  expect(jyutpingOf('上船')).toBe('soeng5 syun4');
});

test("CC-Canto's typing mistakes are left out: one syllable for each character", () => {
  const readings: Record<string, string> = require('../../assets/dict/canto-readings.json');
  const words = Object.keys(readings).filter((w) => /^\p{Script=Han}+$/u.test(w));
  expect(words.filter((w) => !new RegExp(`^[a-z]+[1-6]( [a-z]+[1-6]){${[...w].length - 1}}$`).test(readings[w]))).toEqual([]);
});

test('"want to", "pay", "won\'t" and "can\'t" are said the Cantonese way', () => {
  expect(canto('想要')).toEqual({ text: '想', jyutping: 'soeng2', spoken: true });
  expect(canto('付钱')).toEqual({ text: '畀錢', jyutping: 'bei2 cin2', spoken: true });
  expect(canto('不会')).toEqual({ text: '唔會', jyutping: 'm4 wui5', spoken: true });
  expect(canto('不能')).toEqual({ text: '唔可以', jyutping: 'm4 ho2 ji5', spoken: true });
});

test('everyday answers are said the Cantonese way too', () => {
  expect(cantoneseFor(searchEnglish('where is')[0])).toEqual({ text: '喺邊度', jyutping: 'hai2 bin1 dou6', spoken: true });
  expect(cantoneseFor(searchEnglish('umbrella')[0])).toEqual({ text: '遮', jyutping: 'ze1', spoken: true });
  expect(cantoneseFor(searchEnglish('hotel')[0])).toEqual({ text: '酒店', jyutping: 'zau2 dim3', spoken: true }); // 飯店 is Taiwan's
  expect(cantoneseFor(searchEnglish('can')[0])).toMatchObject({ text: '可以', jyutping: 'ho2 ji5' }); // 得 comes after a verb, not before
});

test('every word said the Cantonese way has a reading for each character, and the web version has its sounds', () => {
  const clips = JSON.parse(fs.readFileSync('assets/voice/cantonese.dict', 'utf8')) as Record<string, unknown>;
  const words = Object.values(CANTONESE_WORDS);
  expect(words.length).toBeGreaterThan(200);
  expect(words.filter((word) => {
    const chars = [...word];
    const read = jyutpingOf(word).split(' ');
    return read.length !== chars.length || read.some((syllable, i) => !clips[syllable] && !clips[chars[i]]);
  })).toEqual([]);
});

test('every word and phrase in the lessons is read as they teach it', () => {
  const words = lessonUnits('cantonese').flatMap((u) => [...u.items, ...u.phrases]);
  expect(words.length).toBeGreaterThan(800);
  expect(words.filter((w) => jyutpingOf(w.text) !== w.syllables.map((s) => s.base + s.tone).join(' ')).map((w) => `${w.text} ${jyutpingOf(w.text)}`)).toEqual([]);
});

test.each([
  ['少辣。', 'siu2 laat6'],
  ['巴士站喺邊度？', 'baa1 si2 zaam6 hai2 bin1 dou6'],
  ['去地鐵站點行？', 'heoi3 dei6 tit3 zaam6 dim2 haang4'],
  ['可唔可以平啲？', 'ho2 m4 ho2 ji5 peng4 di1'],
  ['可唔可以碌卡？', 'ho2 m4 ho2 ji5 luk1 kaat1'],
  ['有冇英文餐牌？', 'jau5 mou5 jing1 man2 caan1 paai2'],
  ['兩位，唔該。', 'loeng5 wai2 m4 goi1'],
  ['我訂咗位。', 'ngo5 deng6 zo2 wai2'],
  ['有冇空房？', 'jau5 mou5 hung1 fong2'],
  ['我唔見咗張房卡。', 'ngo5 m4 gin3 zo2 zoeng1 fong2 kaat1'],
  ['我唔要袋。', 'ngo5 m4 jiu3 doi2'],
  ['呢度有冇人坐？', 'ni1 dou6 jau5 mou5 jan4 co5'],
  ['我坐巴士去。', 'ngo5 co5 baa1 si2 heoi3'],
  ['我睇下先。', 'ngo5 tai2 haa5 sin1'],
  ['可唔可以借你部手機用下？', 'ho2 m4 ho2 ji5 ze3 nei5 bou6 sau2 gei1 jung6 haa5'],
  ['喺邊度可以買悠遊卡？', 'hai2 bin1 dou6 ho2 ji5 maai5 jau4 jau4 kaat1'],
  ['WiFi 密碼係幾多？', 'mat6 maa5 hai6 gei2 do1'], // Latin letters don't shift the readings after them
])('the words of %s are read as people say them there', (sentence, said) => {
  expect(jyutpingInSentence(segment(sentence).map((s) => s.word)).filter(Boolean).join(' ')).toBe(said);
});
