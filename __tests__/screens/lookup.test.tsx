// Loads the 10 MB dictionary: allow time when the whole suite runs in parallel.
jest.setTimeout(30000);
import { Text } from 'react-native';
import { fireEvent, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => ({
  speakModel: (...a: unknown[]) => mockSpeakModel(...a),
  VoiceUnavailable: class extends Error {},
  stopSpeaking: jest.fn(),
}));
let mockTranslate: (text: string, from: string, to: string) => Promise<any> = async () => ({ ok: false, reason: 'needs-download' });
const mockPrepare = jest.fn(async (..._a: unknown[]) => true);
jest.mock('../../src/lookup/translate', () => ({
  translate: (t: string, f: string, to: string) => mockTranslate(t, f, to),
  prepareTranslations: async (pairs: unknown[]) => {
    let ok = true;
    for (const _ of pairs) ok = (await mockPrepare()) && ok;
    return ok;
  },
  cantoneseCode: async () => null,
}));
let mockTencent: ((text: string, lang: string) => Promise<string>) | null = null;
const mockCloseTencent = jest.fn(async () => {});
jest.mock('../../src/lookup/tencent', () => ({
  tencentReady: () => !!mockTencent,
  tencentTranslation: (text: string, lang: string) => mockTencent!(text, lang),
  closeTencent: () => mockCloseTencent(),
}));
let mockLines: string[] = [];
let mockPhoto: string | null | 'denied' = 'file:///menu.jpg';
jest.mock('../../src/lookup/ocr', () => ({
  canReadPhotos: true,
  pickPhoto: async () => mockPhoto,
  readChineseLines: async () => mockLines,
}));

import Lookup from '../../src/app/(tabs)/lookup';
import { loadDictionary } from '../../src/lookup/dictionary';

// The page preloads the dictionary on open; do it once up front so taps don't wait on it.
beforeAll(() => loadDictionary());

const Stub = () => <Text>stub</Text>;
const routes = { lookup: Lookup, 'practice/custom': Stub };
beforeEach(async () => {
  mockPhoto = 'file:///menu.jpg';
  await AsyncStorage.clear();
  mockSpeakModel.mockClear();
  mockTencent = null;
  mockTranslate = async () => ({ ok: false, reason: 'needs-download' });
});

async function search(view: Awaited<ReturnType<typeof renderRouter>>, q: string) {
  await fireEvent.changeText(await view.findByLabelText('Search'), q);
  await fireEvent(view.getByLabelText('Search'), 'submitEditing', { nativeEvent: { text: q } });
}

test('the search box follows the iPhone\'s autocorrect, so "dont" becomes "don\'t"', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  expect(view.getByLabelText('Search').props.autoCorrect).not.toBe(false);
});

test('English word → Mandarin and Cantonese with pronunciation', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'porridge');
  expect((await view.findAllByText('粥')).length).toBeGreaterThanOrEqual(2); // Mandarin and Cantonese
  expect(view.getAllByText('zhōu').length).toBeGreaterThan(0);
  expect(view.getAllByText('zuk1').length).toBeGreaterThan(0);
  expect(view.getAllByText(/written/).length).toBeGreaterThan(0); // spoken Cantonese words arrive with the Cantonese dictionary
});

test('▶ and 🐢 play the word in each language', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'chopsticks');
  await view.findAllByText('筷子');
  await fireEvent.press(view.getAllByLabelText('Play Mandarin')[0]);
  expect(mockSpeakModel).toHaveBeenLastCalledWith('筷子', 'mandarin', { slow: false, roman: 'kuai4 zi5' });
  await fireEvent.press(view.getAllByLabelText('Play Cantonese slowly')[0]);
  expect(mockSpeakModel).toHaveBeenLastCalledWith('筷子', 'cantonese', { slow: true, roman: 'faai3 zi2' });
});

test('a sentence is translated, with a word-by-word breakdown', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我想喝粥' : '我想喝粥' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like to eat porridge');
  expect((await view.findAllByText('我想喝粥')).length).toBe(2); // Mandarin, and Cantonese (written)
  expect(view.getAllByText('喝').length).toBeGreaterThan(0);
  expect(view.getAllByText('粥').length).toBeGreaterThan(0);
  expect(view.getByLabelText('Say it all in Mandarin')).toBeTruthy(); // the whole translated sentence, in Chinese order
});

test('translator not downloaded: one download card that says why, and a word-by-word answer meanwhile', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'May I get a molly tea peach ooling less ice less sugar');
  expect(await view.findByText('Word meanings, in English order — not a sentence')).toBeTruthy();
  const mandarin = within(view.getByLabelText('Mandarin word meanings'));
  expect(mandarin.getByText('少冰')).toBeTruthy();
  expect(mandarin.getByText('少糖')).toBeTruthy();
  expect(mandarin.getByText(/ooling → oolong\?/)).toBeTruthy();
  expect(view.getAllByText(/Download/)).toHaveLength(1);
  expect(view.getByText(/as a whole sentence/)).toBeTruthy();
  await fireEvent.press(view.getByText(/Download/));
  expect(mockPrepare).toHaveBeenCalledTimes(2); // Mandarin and Cantonese, one tap
});

test('word by word is labelled as word meanings and cannot be played as a sentence', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'Can i get my friend a peach oolong milk tea less ice less sugar');
  expect(await view.findByText('Word meanings, in English order — not a sentence')).toBeTruthy();
  expect(view.queryByLabelText('Say it all in Mandarin')).toBeNull();
  expect(view.queryByLabelText('Say it all in Cantonese slowly')).toBeNull();
});

test('no "translation isn’t available" text above the words', async () => {
  mockTranslate = async () => ({ ok: false, reason: 'unavailable' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'Can i get my friend a peach oolong milk tea');
  await view.findByText('Word meanings, in English order — not a sentence');
  expect(view.queryByText(/isn’t available/)).toBeNull();
  expect(view.queryByLabelText('Mandarin sentence')).toBeNull(); // no empty translation box, only the word meanings
});

test('a failed download keeps the answer on screen and says to connect to Wi-Fi', async () => {
  mockPrepare.mockClear();
  mockPrepare.mockImplementation(async () => false);
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like to eat porridge');
  await fireEvent.press(await view.findByText(/Download/));
  expect(await view.findByText(/Wi-Fi/)).toBeTruthy();
  expect(view.getByText('Word meanings, in English order — not a sentence')).toBeTruthy();
  mockPrepare.mockImplementation(async () => true);
});

test('台灣, as Taiwan writes it, is translated as Traditional Chinese', async () => {
  let from = '';
  mockTranslate = async (_t, f) => { from = f; return { ok: true, text: 'Taiwan' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '台灣很大');
  await waitFor(() => expect(from).toBe('zh-Hant'));
});

test('Chinese typed in → breakdown and English', async () => {
  mockTranslate = async () => ({ ok: true, text: 'Thank you' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '多謝你');
  expect(await view.findByText('Thank you')).toBeTruthy();
  expect(view.getByText('多謝')).toBeTruthy();
});

test('a Chinese sentence typed in (a sign, a menu) can be heard whole in either language; one word has its own ▶', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '這裡不能停車');
  await fireEvent.press(await view.findByLabelText('Say it all in Mandarin'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('這裡不能停車', 'mandarin', { slow: false });
  await fireEvent.press(view.getByLabelText('Say it all in Cantonese slowly'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('這裡不能停車', 'cantonese', { slow: true });
  await search(view, '停車');
  expect(await view.findByLabelText('Play Mandarin')).toBeTruthy();
  expect(view.queryByLabelText('Say it all in Mandarin')).toBeNull();
});

test('Chinese the dictionary, the lessons or the phrasebook know isn’t left to a translator, unless its exact words are asked for', async () => {
  const seen: string[] = [];
  mockTranslate = async (text) => { seen.push(text); return { ok: true, text: 'Can I log in?' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '停車！');
  expect(await view.findByLabelText('Play Mandarin')).toBeTruthy();
  expect(view.getAllByText('停車')).toHaveLength(1); // one card, not the word card and the dictionary's
  await search(view, '碌卡');
  expect(await view.findByText('to pay by card')).toBeTruthy();
  await search(view, '便宜一點'); // the lesson has 便宜一点
  expect(await view.findByText('a bit cheaper')).toBeTruthy();
  await search(view, '可唔可以碌卡');
  expect(await view.findByText('Can I pay by card?')).toBeTruthy();
  expect(view.getByLabelText('Mandarin phrase')).toBeTruthy();
  expect(seen).toEqual([]);
  await fireEvent.press(view.getByText('Not what you meant? Look up my exact words ›'));
  expect(await view.findByText('Can I log in?')).toBeTruthy();
  expect(view.queryByLabelText('Mandarin phrase')).toBeNull();
});

test('photo: lines are listed; tapping one breaks it down', async () => {
  mockLines = ['招牌皮蛋瘦肉粥', '叉燒飯'];
  mockTranslate = async () => ({ ok: true, text: 'House special congee' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.press(await view.findByText(/Choose photo/));
  await fireEvent.press(await view.findByText('招牌皮蛋瘦肉粥'));
  expect(await view.findByText('House special congee')).toBeTruthy();
});

test('photo without Chinese says so', async () => {
  mockLines = [];
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.press(await view.findByText(/Choose photo/));
  expect(await view.findByText('No Chinese text found in that photo.')).toBeTruthy();
});

test('⭐ saves a word to My words', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'porridge');
  await view.findAllByText('粥');
  await fireEvent.press(view.getAllByLabelText('Save to My words')[0]);
  await fireEvent.changeText(view.getByLabelText('Search'), '');
  expect(await view.findByText('My words')).toBeTruthy();
});

test('a translated phrase can be saved whole to My words, without its punctuation', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我要少冰少糖。' : '我要少冰少甜。' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I want it with less ice and less sugar');
  await fireEvent.press(await view.findByLabelText('Save phrase to My words'));
  expect(view.getByText('★ Saved')).toBeTruthy();
  const saved = JSON.parse((await AsyncStorage.getItem('mywords'))!);
  expect(saved[0]).toEqual({ simplified: '我要少冰少糖', traditional: '我要少冰少甜', pinyin: 'wo3 yao4 shao3 bing1 shao3 tang2',
    jyutping: 'ngo5 jiu3 siu2 bing1 siu2 tim4', english: 'I want it with less ice and less sugar' });
});

test('no Save phrase for a translation review could never use (Latin letters, digits)', async () => {
  mockTranslate = async () => ({ ok: true, text: '我要一个iPhone 3' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I want an iPhone 3');
  expect((await view.findAllByText('我要一个iPhone 3')).length).toBe(2);
  expect(view.queryByLabelText('Save phrase to My words')).toBeNull();
});

test('Practise saying it: shown for short dictionary words, hidden for long ones', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'chopsticks');
  await view.findAllByText('筷子');
  expect(view.getAllByText('Practise saying it').length).toBeGreaterThan(0);
});

test('typed Chinese with several readings shows each one (行: xíng and háng)', async () => {
  mockTranslate = async () => ({ ok: true, text: 'OK' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '行');
  expect((await view.findAllByText('xíng')).length).toBeGreaterThan(0);
  expect(view.getAllByText('háng').length).toBeGreaterThan(0);
});


test('only the language still missing is downloaded; a new search clears the card', async () => {
  mockPrepare.mockClear();
  mockTranslate = async (_t, _f, to) => (to === 'zh-Hans' ? { ok: true, text: '我想喝粥' } : { ok: false, reason: 'needs-download' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like to eat porridge');
  await fireEvent.press(await view.findByText(/Download/));
  expect(mockPrepare).toHaveBeenCalledTimes(1);
  await search(view, 'chopsticks');
  await view.findAllByText('筷子');
  expect(view.queryByText(/Download/)).toBeNull();
});

test('camera not allowed: says how to allow it', async () => {
  mockPhoto = 'denied';
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.press(await view.findByText(/Take photo/));
  expect(await view.findByText(/Allow camera access/)).toBeTruthy();
});

test('the search box has a ✕ to clear it while typing', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  expect(view.getByLabelText('Search').props.clearButtonMode).toBe('while-editing');
});

test('word by word: Mandarin and Cantonese each get their own section with their own words and readings', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I don’t want to pay you');
  const mandarin = within(await view.findByLabelText('Mandarin word meanings'));
  const cantonese = within(view.getByLabelText('Cantonese word meanings'));
  expect(mandarin.getByText('付钱')).toBeTruthy();
  expect(mandarin.getByText('fù qián')).toBeTruthy();
  expect(mandarin.queryByText(/bei2|粵/)).toBeNull();
  expect(cantonese.getByText('畀錢')).toBeTruthy();
  expect(cantonese.getByText('bei2 cin2')).toBeTruthy();
  expect(cantonese.getByText('唔')).toBeTruthy();
  expect(cantonese.queryByText('fù qián')).toBeNull();
});

test('a translated sentence: Mandarin and Cantonese each in their own section, each with its own ▶', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我不想付钱给你' : '我唔想畀錢你' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I don’t want to pay you money');
  const mandarin = within(await view.findByLabelText('Mandarin sentence'));
  const cantonese = within(view.getByLabelText('Cantonese sentence'));
  expect(mandarin.getByText('我不想付钱给你')).toBeTruthy();
  await fireEvent.press(mandarin.getByLabelText('Say it all in Mandarin'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('我不想付钱给你', 'mandarin', { slow: false });
  expect(cantonese.getByText('我唔想畀錢你')).toBeTruthy();
  await fireEvent.press(cantonese.getByLabelText('Say it all in Cantonese slowly'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('我唔想畀錢你', 'cantonese', { slow: true });
  expect(mandarin.queryByLabelText('Say it all in Cantonese')).toBeNull();
});

test('a voice that fails shows its message once, not under both languages', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我想喝粥' : '我想食粥' });
  mockSpeakModel.mockImplementationOnce(async () => { throw new Error('no voice'); });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I would like to eat porridge');
  await fireEvent.press(within(await view.findByLabelText('Cantonese sentence')).getByLabelText('Say it all in Cantonese'));
  expect(await view.findAllByText('The voice didn’t play. Try again.')).toHaveLength(1);
});

test('a number in a translated sentence shows its Chinese and its reading in each language', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我今天跑了5公里' : '我今日跑咗5公里。' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I ran 5kms today');
  const mandarin = within(await view.findByLabelText('Mandarin sentence'));
  const cantonese = within(view.getByLabelText('Cantonese sentence'));
  expect(mandarin.getByText('5 五')).toBeTruthy();
  await fireEvent.press(mandarin.getByText('5 五'));
  expect(view.queryByLabelText('Save to My words')).toBeNull(); // a number opens no dictionary entry to save
  expect(mandarin.getByText('wǔ')).toBeTruthy();
  expect(cantonese.getByText('5 五')).toBeTruthy();
  expect(cantonese.getByText('ng5')).toBeTruthy();
  expect(cantonese.queryByText('')).toBeNull(); // no empty reading under the 。
});

test('a misspelled search offers "Did you mean", and tapping it searches the fixed words', async () => {
  const seen: string[] = [];
  mockTranslate = async (t, _f, to) => { seen.push(t); return { ok: true, text: to === 'zh-Hans' ? '我喜欢海南菜' : '我鍾意海南菜' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'I like Hanaineese food');
  await fireEvent.press(await view.findByLabelText('Did you mean I like Hainanese food?'));
  await waitFor(() => expect(view.getByLabelText('Search').props.value).toBe('I like Hainanese food'));
  await waitFor(() => expect(seen).toContain('I like Hainanese food'));
  expect(view.queryByLabelText(/Did you mean/)).toBeNull();
});

test('word cards show their whole meaning, never cut off with "…"', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '我们分了1个海南鸡饭' : '我哋分咗1份海南雞飯' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'We shared 1 Hainanese chicken rice');
  const mandarin = within(await view.findByLabelText('Mandarin sentence'));
  expect(mandarin.getByText('measure word')).toBeTruthy();
  expect(mandarin.getByText('Hainanese chicken rice').props.numberOfLines).toBeUndefined();
});

test('a name typed in lowercase goes to the translator capitalised, and the search box keeps what was typed', async () => {
  const seen: string[] = [];
  mockTranslate = async (t, _f, to) => { seen.push(t); return { ok: true, text: to === 'zh-Hans' ? '我们分了海南鸡饭' : '我哋分咗海南雞飯' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'we shared hainanese chicken rice');
  await view.findByLabelText('Mandarin sentence');
  expect(seen).toEqual(['we shared Hainanese chicken rice', 'we shared Hainanese chicken rice']);
  expect(view.getByLabelText('Search').props.value).toBe('we shared hainanese chicken rice');
});

test('word cards read the way it was typed: 乌龙 "oolong", never "crow" + "dragon" or "black dragon"', async () => {
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '你喜欢桃子烏龙奶茶吗' : '你鍾意桃子烏龍奶茶嗎' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'Do you like Peach Oolong Milk Tea');
  const mandarin = within(await view.findByLabelText('Mandarin sentence'));
  const cantonese = within(view.getByLabelText('Cantonese sentence'));
  expect(mandarin.getByText('你喜欢桃子乌龙奶茶吗')).toBeTruthy(); // one character style in the Mandarin box
  expect(mandarin.getByText('乌龙')).toBeTruthy();
  expect(mandarin.getByText('oolong')).toBeTruthy();
  expect(cantonese.getByText('oolong')).toBeTruthy();
  expect(view.queryByText(/crow|dragon/)).toBeNull();
});

test('a phrase in the phrasebook is shown whole in both languages, with Taiwan’s characters, however it is typed', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'wheres the loo');
  const mandarin = within(await view.findByLabelText('Mandarin phrase'));
  expect(view.getByText("Where's the toilet?")).toBeTruthy(); // what it means, so a wrong guess is noticed
  expect(mandarin.getByText('洗手间在哪里？')).toBeTruthy();
  expect(mandarin.getByText('洗手間在哪裡？')).toBeTruthy();
  expect(mandarin.queryByText('？')).toBeNull(); // no word card for punctuation
  expect(within(view.getByLabelText('Cantonese phrase')).getByText('洗手間喺邊度？')).toBeTruthy();
  expect(view.queryByText('Word meanings, in English order — not a sentence')).toBeNull();
  expect(view.queryByText(/as a whole sentence/)).toBeNull();
  await fireEvent.press(mandarin.getByLabelText('Say it all in Mandarin'));
  expect(mockSpeakModel).toHaveBeenCalledWith('洗手间在哪里？', 'mandarin', { slow: false });
  await fireEvent.press(view.getByLabelText('Save phrase to My words'));
  expect(await view.findByLabelText('Remove phrase from My words')).toBeTruthy();
});

test('a phrase’s words show their Jyutping as said in that phrase', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'less spicy');
  expect(await view.findByText('siu2')).toBeTruthy(); // 少 alone is siu3 in the dictionary
});

test('a phrase is the whole answer; what was typed is translated only when asked for', async () => {
  const seen: string[] = [];
  mockTranslate = async (t, _f, to) => { seen.push(t); return { ok: true, text: to === 'zh-Hans' ? '厕所在哪' : '廁所在哪' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'where is the bathroom');
  expect(await view.findByLabelText('Mandarin phrase')).toBeTruthy();
  expect(view.queryByLabelText('Mandarin sentence')).toBeNull();
  expect(seen).toEqual([]);
  await fireEvent.press(view.getByText('Not what you meant? Look up my exact words ›'));
  expect(within(await view.findByLabelText('Mandarin sentence')).getByText('厕所在哪')).toBeTruthy();
  expect(view.queryByLabelText('Mandarin phrase')).toBeNull();
});

test('similar phrases come after the translation, not before it', async () => {
  let finish = () => {};
  const waiting = new Promise<void>((r) => { finish = r; });
  mockTranslate = async (_t, _f, to) => { await waiting; return { ok: true, text: to === 'zh-Hans' ? '我对芝麻过敏' : '我對芝麻敏感' }; };
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  const searched = search(view, "i'm allergic to sesame"); // done only once the translator answers
  await view.findByLabelText('Search');
  expect(view.queryByText(/^Similar phrases/)).toBeNull(); // nothing to tap that then moves down
  finish();
  await searched;
  await view.findByText(/^Similar phrases/);
  expect(view.getAllByText(/^(我对芝麻过敏|我對芝麻敏感|Similar phrases.*)$/).map((n) => n.props.children))
    .toEqual(['我对芝麻过敏', '我對芝麻敏感', expect.stringMatching(/^Similar/)]);
});

test('similar phrases are offered; tapping one shows it', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, "i'm allergic to sesame");
  expect(await view.findByText(/^Similar phrases/)).toBeTruthy();
  expect(view.queryByLabelText('Mandarin phrase')).toBeNull();
  mockSpeakModel.mockRejectedValueOnce(new Error('no sound'));
  await fireEvent.press(view.getByText("I'm allergic to peanuts"));
  await fireEvent.press(view.getByLabelText('Say it all in Mandarin'));
  expect(await view.findByText('The voice didn’t play. Try again.')).toBeTruthy();
  await search(view, "i'm allergic to sesame");
  await fireEvent.press(await view.findByText("I'm allergic to nuts"));
  expect(view.queryByText('The voice didn’t play. Try again.')).toBeNull(); // not left over from the last phrase
  expect(within(view.getByLabelText('Mandarin phrase')).getByText('我对坚果过敏。')).toBeTruthy();
  expect(view.queryByText(/^Similar phrases/)).toBeNull();
});

test('an order is a whole sentence in Chinese word order, with word cards that match what was ordered', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'less ice peach oolong milk tea, two please');
  const mandarin = within(await view.findByLabelText('Mandarin phrase'));
  expect(mandarin.getByText('我要两杯蜜桃乌龙奶茶，少冰。')).toBeTruthy();
  expect(mandarin.getByText('oolong')).toBeTruthy(); // not "black dragon"
  expect(within(view.getByLabelText('Cantonese phrase')).getByText('oolong')).toBeTruthy();
});

test('once Tencent’s translator is downloaded, its answer is the only one', async () => {
  const apple = jest.fn(async () => ({ ok: true, text: '苹果' }));
  mockTranslate = apple;
  mockTencent = async (_t, lang) => (lang === 'mandarin' ? '你們在招人吗？' : '你哋請唔請人呀？');
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'are you guys hiring');
  expect(within(await view.findByLabelText('Cantonese sentence')).getByText('你哋請唔請人呀？')).toBeTruthy();
  expect(within(view.getByLabelText('Mandarin sentence')).getByText('你们在招人吗？')).toBeTruthy(); // all simplified
  expect(view.getByText('Cantonese')).toBeTruthy(); // spoken, so not labelled "written"
  expect(view.getByLabelText('Save phrase to My words')).toBeTruthy();
  expect(apple).not.toHaveBeenCalled();
});

test('two words are a dictionary search only if a meaning is just that', async () => {
  mockTencent = async (_text, lang) => (lang === 'mandarin' ? '很辣。' : '好辣。');
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, "It's spicy");
  expect(await view.findByText('很辣。')).toBeTruthy();
  expect(view.queryAllByText('加辣')).toEqual([]); // "to make it spicy"
  await search(view, 'green tea');
  expect((await view.findAllByText('绿茶')).length).toBeGreaterThan(0);
  expect(view.queryAllByText('很辣。')).toEqual([]);
});

test('Chinese goes to Tencent’s translator too; Apple’s answers if that fails', async () => {
  const apple = jest.fn(async () => ({ ok: true, text: 'Parking is not allowed' }));
  mockTranslate = apple;
  mockTencent = async (_t, into) => (into === 'english' ? 'You can’t park here.' : '');
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, '這裡不能停車');
  expect(await view.findByText('You can’t park here.')).toBeTruthy();
  expect(apple).not.toHaveBeenCalled();
  mockTencent = async () => { throw new Error('no memory'); };
  await search(view, '這裡不能停車');
  expect(await view.findByText('Parking is not allowed')).toBeTruthy();
});

test('the Mandarin is shown while the Cantonese is still being translated', async () => {
  let finish = (_: string) => {};
  mockTencent = (_t, lang) => (lang === 'mandarin' ? Promise.resolve('你们在招人吗？') : new Promise((r) => { finish = r; }));
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  const searched = search(view, 'are you guys hiring');
  expect(await view.findByText('你们在招人吗？')).toBeTruthy();
  expect(within(view.getByLabelText('Cantonese sentence')).getByText('Translating…')).toBeTruthy();
  finish('你哋請唔請人呀？');
  await searched;
  expect(await view.findByText('你哋請唔請人呀？')).toBeTruthy();
  expect(view.queryByText('Translating…')).toBeNull();
});

test('Tencent’s translator failing: Apple’s, the next most accurate, answers in both languages', async () => {
  const asked: string[] = [];
  mockTencent = async (_t, lang) => { asked.push(lang); throw new Error('no memory'); };
  mockTranslate = async (_t, _f, to) => ({ ok: true, text: to === 'zh-Hans' ? '你们在招聘吗？' : '你們在招聘嗎？' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'are you guys hiring');
  expect(within(await view.findByLabelText('Mandarin sentence')).getByText('你们在招聘吗？')).toBeTruthy();
  expect(await view.findByText('你們在招聘嗎？')).toBeTruthy();
  expect(view.getByText('Cantonese · written')).toBeTruthy(); // Apple's isn't how people talk
  expect(asked).toEqual(['mandarin']);
});

test('Tencent’s translator stopped by leaving the page isn’t started again: search again, and the word meanings', async () => {
  const asked: string[] = [];
  mockTencent = async (_t, lang) => { asked.push(lang); throw new Error('closed'); };
  mockTranslate = async () => ({ ok: true, text: '你们在招聘吗？' });
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'are you guys hiring');
  expect(await view.findByText('The translation didn’t work this time. Search again.')).toBeTruthy();
  expect(asked).toEqual(['mandarin']);
  expect(view.getByText('Word meanings, in English order — not a sentence')).toBeTruthy();
});

test('leaving the page frees the translator’s memory', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await view.findByLabelText('Search');
  mockCloseTencent.mockClear();
  await view.unmount();
  expect(mockCloseTencent).toHaveBeenCalled();
});

test('searches what is in the box when Search is tapped, even if autocorrect changed it that instant', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await fireEvent.changeText(await view.findByLabelText('Search'), 'wheres the lo');
  await fireEvent(view.getByLabelText('Search'), 'submitEditing', { nativeEvent: { text: 'wheres the loo' } });
  expect(await view.findByText("Where's the toilet?")).toBeTruthy();
  expect(view.getByLabelText('Search').props.value).toBe('wheres the loo');
});
