const mockPlay = jest.fn(async (..._a: unknown[]) => {});
const mockStop = jest.fn();
jest.mock('../../src/audio/play.web', () => ({ playUriToEnd: (...a: unknown[]) => mockPlay(...a), stopPlayback: () => mockStop() }));
jest.mock('../../src/audio/session.web', () => ({ setPlaybackMode: async () => {} }));
jest.mock('../../assets/voice/mandarin.dict', () => 'mandarin');
jest.mock('../../assets/voice/en.dict', () => 'en');
jest.mock('../../assets/voice/mandarin.voice', () => 'mandarin sound');
jest.mock('../../assets/voice/en.voice', () => 'en sound');
/** Each "sound file" is letters, so what was played can be read back. */
const mockIndex: Record<string, object> = {
  mandarin: { 我: [0, 1], 要: [1, 2], 我要: [2, 4], 奶茶: [4, 6], 马: [6, 7], 水: [7, 8], 量: [8, 9], liang4: [9, 10], shui2: [10, 11], 饺: [11, 12], '。': [12, 13] },
  en: { 'Not quite.': [0, 2], '。': [2, 3] },
};
jest.mock('../../src/lookup/dictFile.web', () => ({
  readDictFile: async (asset: string) => mockIndex[asset],
  readAsset: async (asset: string) => new Response(({ 'mandarin sound': 'abCDEFghijkl_', 'en sound': 'NQ-' } as Record<string, string>)[asset]),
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

test('a character with no clip is an error, never a sentence with a word missing', async () => {
  await expect(speakModel('我龘', 'mandarin')).rejects.toThrow('龘');
  expect(mockPlay).not.toHaveBeenCalled();
});

test('Cantonese has no clips yet, and says so', async () => {
  await expect(speakModel('詩', 'cantonese')).rejects.toBeInstanceOf(VoiceUnavailable);
});

test('stopping while the clips are still loading plays nothing', async () => {
  const p = speakModel('马', 'mandarin');
  stopSpeaking();
  await p;
  expect(mockPlay).not.toHaveBeenCalled();
  expect(mockStop).toHaveBeenCalled();
});
