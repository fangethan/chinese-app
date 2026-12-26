// Loads the Mandarin and Cantonese dictionaries.
jest.setTimeout(60000);
import { loadDictionary, lookupChinese, searchEnglish, segment } from '../../src/lookup/dictionary';
import { cantoneseFor, jyutpingInSentence, jyutpingOf } from '../../src/lookup/cantonese';
import { lessonWords } from '../../src/lookup/taught';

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

test('every word the lessons teach is read as they teach it', () => {
  const words = lessonWords('cantonese');
  expect(words.length).toBeGreaterThan(600);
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
  ['我睇下先。', 'ngo5 tai2 haa5 sin1'],
  ['可唔可以借你部手機用下？', 'ho2 m4 ho2 ji5 ze3 nei5 bou6 sau2 gei1 jung6 haa5'],
  ['喺邊度可以買悠遊卡？', 'hai2 bin1 dou6 ho2 ji5 maai5 jau4 jau4 kaat1'],
])('the words of %s are read as people say them there', (sentence, said) => {
  expect(jyutpingInSentence(segment(sentence).map((s) => s.word)).filter(Boolean).join(' ')).toBe(said);
});
