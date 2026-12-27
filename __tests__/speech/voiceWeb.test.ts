const mockPlay = jest.fn(async (..._a: unknown[]) => {});
const mockStop = jest.fn();
jest.mock('../../src/audio/play.web', () => ({ playUriToEnd: (...a: unknown[]) => mockPlay(...a), stopPlayback: () => mockStop() }));
jest.mock('../../src/audio/session.web', () => ({ setPlaybackMode: async () => {} }));
jest.mock('../../assets/voice/mandarin.dict', () => 'mandarin');
jest.mock('../../assets/voice/cantonese.dict', () => 'cantonese');
jest.mock('../../assets/voice/en.dict', () => 'en');
jest.mock('../../assets/voice/mandarin.voice', () => 'mandarin sound');
jest.mock('../../assets/voice/cantonese.voice', () => 'cantonese sound');
jest.mock('../../assets/voice/en.voice', () => 'en sound');
/** Each "sound file" is letters, so what was played can be read back. */
const mockIndex: Record<string, object> = {
  mandarin: { 我: [0, 1], 要: [1, 2], 我要: [2, 4], 奶茶: [4, 6], 马: [6, 7], 水: [7, 8], 量: [8, 9], liang4: [9, 10], shui2: [10, 11], 饺: [11, 12], '。': [12, 13], 八: [13, 14], 十: [14, 15] },
  cantonese: { 你好: [0, 2], 試: [2, 3], si3: [3, 4], '。': [4, 5] },
  en: { 'Not quite.': [0, 2], '。': [2, 3], T: [3, 4] },
};
jest.mock('../../src/lookup/dictFile.web', () => ({
  readDictFile: async (asset: string) => mockIndex[asset],
  readAsset: async (asset: string) => new Response(({ 'mandarin sound': 'abCDEFghijkl_mn', 'cantonese sound': 'NHts_', 'en sound': 'NQ-T' } as Record<string, string>)[asset]),
}));

import { speakModel, speakParts, stopSpeaking, VoiceUnavailable } from '../../src/speech/voice.web';

const played: Blob[] = [];
beforeEach(() => {
  jest.clearAllMocks();
  played.length = 0;
  URL.createObjectURL = (b) => { played.push(b as Blob); return `blob:${played.length}`; };
  URL.revokeObjectURL = jest.fn();
});

test('plays a sentence it has never seen as one sound, made from the longest clips it has', async () => {
  await speakModel('我要奶茶，马', 'mandarin');
  expect(mockPlay).toHaveBeenCalledTimes(1);
  expect(await played[0].text()).toBe('CDEF_g'); // with a short pause at the comma
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
});

test('a spoken correction mixes English and Chinese in order, with a short pause between', async () => {
  await speakParts([{ text: 'Not quite.', lang: 'en' }, { text: '马', lang: 'mandarin' }]);
  expect(await played[0].text()).toBe('NQ_g');
});

test('a dictionary word is said the way its card reads: 量 is liàng in 水量, and 水 is shuí in 水饺', async () => {
  await speakModel('水量', 'mandarin', { roman: 'shui3 liang4' });
  await speakModel('水饺', 'mandarin', { roman: 'shui3 jiao3' });
  await speakModel('水量', 'mandarin');
  expect(await Promise.all(played.map((b) => b.text()))).toEqual(['hj', 'kl', 'hi']);
});

test('slow plays the same sound slower', async () => {
  await speakModel('马', 'mandarin');
  await speakModel('马', 'mandarin', { slow: true });
  const [normal, slow] = mockPlay.mock.calls.map((c) => (c[1] as { rate: number }).rate);
  expect(normal).toBe(1);
  expect(slow).toBeLessThan(1);
});

test('Cantonese has clips of its own, and none of Mandarin’s tone changes', async () => {
  await speakModel('你好，試', 'cantonese');
  await speakModel('試試', 'cantonese', { roman: 'si3 si3' });
  expect(await Promise.all(played.map((b) => b.text()))).toEqual(['NH_t', 'ss']);
});

test('digits are read as a number, or one by one where the card reads them so', async () => {
  await speakModel('要88', 'mandarin');
  await speakModel('88', 'mandarin', { roman: 'liang4 liang4' });
  expect(await Promise.all(played.map((b) => b.text()))).toEqual(['bmnm', 'jj']);
});

test('a capital letter in a word (T恤) is said by its name; an English word (打call) isn’t spelled out', async () => {
  await speakModel('T要', 'mandarin');
  await speakModel('Ｔ要', 'mandarin'); // as CC-Canto writes it
  expect(await Promise.all(played.map((b) => b.text()))).toEqual(['Tb', 'Tb']);
  await expect(speakModel('要t', 'mandarin')).rejects.toBeInstanceOf(VoiceUnavailable);
});

test('a character with no clip says so, never a sentence with a word missing', async () => {
  await expect(speakModel('我龘', 'mandarin')).rejects.toBeInstanceOf(VoiceUnavailable);
  expect(mockPlay).not.toHaveBeenCalled();
});

test('stopping while the clips are still loading plays nothing', async () => {
  const p = speakModel('马', 'mandarin');
  stopSpeaking();
  await p;
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockStop).toHaveBeenCalled();
});
