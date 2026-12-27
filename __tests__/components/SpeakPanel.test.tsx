import { Alert } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Evaluation, SoundOutcome } from '../../src/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-file-system', () => ({
  File: class { async bytes() { return new Uint8Array([1]); } },
}));
jest.mock('../../src/audio/useRecorder', () => ({
  MicDenied: class extends Error {},
  useRecorder: () => ({ start: async () => {}, stop: async () => 'file:///rec.wav', recording: false, permission: 'granted' }),
}));
jest.mock('../../src/audio/play', () => {
  const playUri = jest.fn();
  return { playUri, playUriToEnd: jest.fn(async (uri: string) => { playUri(uri); }), stopPlayback: jest.fn() };
});
const mockSpeakParts = jest.fn(async (..._a: unknown[]) => {});
const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => {
  class VoiceUnavailable extends Error { mockLang: string; constructor(l: string) { super("no voice"); this.mockLang = l; } }
  class VoiceDidNotStart extends Error {}
  return {
    VoiceUnavailable,
    VoiceDidNotStart,
    speakParts: (...a: unknown[]) => mockSpeakParts(...a),
    speakModel: (...a: unknown[]) => mockSpeakModel(...a),
    stopSpeaking: jest.fn(),
  };
});
let mockSound: SoundOutcome = { ok: false, reason: 'offline' };
let mockEvaluation: Evaluation;
const mockPrepare = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/recognize', () => ({ checkSounds: jest.fn(async () => mockSound), prepareCheck: (...a: unknown[]) => mockPrepare(...a) }));
jest.mock('../../src/feedback/analyze', () => ({ analyzeAttempt: jest.fn(() => ({ evaluation: mockEvaluation })) }));

const mockSave = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/dev/strictnessCapture', () => ({ saveStrictnessSample: (...a: unknown[]) => mockSave(...a) }));

const mockLogEvent = jest.fn();
jest.mock('../../src/diagnostics/log', () => ({ logEvent: (...a: unknown[]) => mockLogEvent(...a) }));

const mockRecordAttempt = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/weakspots/store', () => ({ recordAttempt: (...a: unknown[]) => mockRecordAttempt(...a) }));

import { SpeakPanel } from '../../src/components/SpeakPanel';
import { getPracticeItem } from '../../src/content/practice';
import { RETRY_COPY } from '../../src/feedback/copy';
import { resetUncheckedWarningForTests } from '../../src/feedback/uncheckedWarning';

const graded = (pass: boolean, soundChecked = true): Evaluation => ({
  kind: 'graded', score: pass ? 100 : 0, soundChecked,
  verdicts: [{
    syllable: { char: '妈', base: 'ma', tone: 1 },
    tone: { expected: 1, detected: pass ? 1 : 3, status: pass ? 'correct' : 'wrong', confidence: 0.9, contour: [], target: [] },
    sound: soundChecked ? { accuracy: 95, errorType: 'None' } : null,
    pass,
  }],
});

const item = getPracticeItem('m-ma1')!;
const onResult = jest.fn();
beforeEach(() => { onResult.mockClear(); mockSpeakModel.mockReset(); mockSpeakModel.mockResolvedValue(undefined); resetUncheckedWarningForTests(); jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });

function screen(mode: 'say' | 'recall' | 'shadow', once = false) {
  const Host = () => <SpeakPanel item={item} mode={mode} onResult={onResult} once={once} />;
  return renderRouter({ index: Host }, { initialUrl: '/' });
}

async function attempt(view: Awaited<ReturnType<typeof renderRouter>>) {
  await fireEvent.press(view.getByLabelText('Record'));
  await fireEvent.press(await view.findByLabelText('Stop recording'));
  await view.findByLabelText('Record');
}

test('say: shows the word and the native voice before speaking; a full pass reports correct', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('say');
  expect(view.getByText('妈')).toBeTruthy();
  expect(view.getByText('▶ Native')).toBeTruthy();
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', tonesOnly: false }));
});

test('the sound check gets ready while the person is speaking, not by just opening the exercise', async () => {
  mockPrepare.mockClear();
  const view = await screen('say');
  expect(mockPrepare).not.toHaveBeenCalled();
  await fireEvent.press(view.getByLabelText('Record'));
  await view.findByLabelText('Stop recording');
  expect(mockPrepare.mock.calls).toEqual([['mandarin']]);
});

test('a failed syllable reports wrong', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'wrong', tonesOnly: false }));
});

test('a long word heard right with one tone off counts: it reports correct, shows the tip and does not talk over you', async () => {
  mockSound = { ok: true, perSyllable: Array.from({ length: 3 }, () => ({ accuracy: 100, errorType: 'None' })), heard: '妈' };
  const [right] = (graded(true) as Extract<Evaluation, { kind: 'graded' }>).verdicts, [off] = (graded(false) as Extract<Evaluation, { kind: 'graded' }>).verdicts;
  mockEvaluation = { kind: 'graded', score: 83, soundChecked: true, verdicts: [off, right, right] };
  mockSpeakParts.mockClear();
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', score: 83 }));
  expect(view.getByText('2 of 3 right ✓')).toBeTruthy();
  expect(view.getByText(/^That counts\. To sound better: 妈/)).toBeTruthy();
  expect(mockSpeakParts).not.toHaveBeenCalled();
});

test('every word heard right but no tone clear enough to check: it counts, and says the tones were not checked', async () => {
  mockSound = { ok: true, perSyllable: Array.from({ length: 2 }, () => ({ accuracy: 100, errorType: 'None' })), heard: '妈妈' };
  const [v] = (graded(true) as Extract<Evaluation, { kind: 'graded' }>).verdicts;
  const unclear = { ...v, tone: { ...v.tone, detected: null, status: 'unsure' as const } };
  mockEvaluation = { kind: 'graded', score: 100, soundChecked: true, verdicts: [unclear, unclear] };
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct' }));
  expect(view.getByText('Every word was understood. The tones weren’t clear enough to check this time.')).toBeTruthy();
  expect(view.queryByText(/correct tone/)).toBeNull(); // no pitch chart: there is no pitch to show
});

test('a Cantonese level tone before calibrating: it counts, and offers to calibrate', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '詩' };
  const [v] = (graded(true) as Extract<Evaluation, { kind: 'graded' }>).verdicts;
  mockEvaluation = { kind: 'graded', score: 100, soundChecked: true, verdicts: [{ ...v, tone: { ...v.tone, status: 'unsure' } }] };
  const Host = () => <SpeakPanel item={getPracticeItem('c-si1')!} mode="say" onResult={onResult} />;
  const view = await renderRouter({ index: Host }, { initialUrl: '/' });
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct' }));
  expect(view.getByText('Every word was understood.')).toBeTruthy();
  expect(view.getByText(/^Calibrate your voice/)).toBeTruthy();
});

test('"try again" reports retry', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = { kind: 'retry', reason: 'silence' };
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'retry', tonesOnly: false }));
});

test('"try again" over a misheard word says what was heard, not that the number of syllables was off', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 0, errorType: 'Mispronunciation' }], heard: '打' };
  mockEvaluation = { kind: 'retry', reason: 'mismatch' };
  const view = await screen('say');
  await attempt(view);
  expect(view.getByText('I heard 打 — try again.')).toBeTruthy();
  expect(view.queryByText(RETRY_COPY.mismatch)).toBeNull();
});

test('a pass without a sound check reports correct, tones only', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = graded(true, false);
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', tonesOnly: true }));
});

test('recall: English only until the first graded attempt, then the answer is revealed', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('recall');
  expect(view.getByText('mum')).toBeTruthy();
  expect(view.queryByText('妈')).toBeNull();
  expect(view.queryByText('mā')).toBeNull();
  expect(view.queryByText('▶ Native')).toBeNull();
  await attempt(view);
  expect(view.getAllByText('妈').length).toBeGreaterThan(0);
  expect(view.getByText('▶ Native')).toBeTruthy();
});

test('recall: 💡 Hint shows the word, how it sounds and its voice before you speak, and the answer says a hint was used', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('recall');
  await fireEvent.press(view.getByText('💡 Hint'));
  expect(view.getByText('妈')).toBeTruthy();
  expect(view.getByText('mā')).toBeTruthy();
  expect(view.getByText('▶ Native')).toBeTruthy();
  expect(view.queryByText('💡 Hint')).toBeNull();
  expect(onResult).not.toHaveBeenCalled();
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', hinted: true }));
});

test('recall without the hint is not marked as hinted; other modes and tests offer none', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('recall');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', hinted: false }));
  expect((await screen('say')).queryByText('💡 Hint')).toBeNull();
  const Test = () => <SpeakPanel item={item} mode="recall" hints={false} />;
  expect((await renderRouter({ index: Test }, { initialUrl: '/' })).queryByText('💡 Hint')).toBeNull();
});

test('shadow: plays the native voice once by itself', async () => {
  const view = await screen('shadow');
  await view.findByLabelText('Record');
  expect(mockSpeakModel).toHaveBeenCalledTimes(1);
  expect(mockSpeakModel).toHaveBeenCalledWith('妈', 'mandarin');
});

test('the spoken explanation of a mistake can be skipped', async () => {
  const voice = jest.requireMock('../../src/speech/voice');
  let finish = () => {};
  mockSpeakParts.mockImplementationOnce(() => new Promise<void>((r) => { finish = r; }));
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say');
  await attempt(view);
  await fireEvent.press(view.getByText('Skip explanation'));
  expect(voice.stopSpeaking).toHaveBeenCalled();
  expect(view.queryByText('Skip explanation')).toBeNull();
  await act(async () => finish());
});

test('the result reads as how many syllables were right, plus how clear the sounds were (not a mixed score)', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say');
  await attempt(view);
  expect(view.getByText('0 of 1 right')).toBeTruthy();
  expect(view.getByText('Sounds: 95%')).toBeTruthy();
  expect(view.queryByText(/^0$/)).toBeNull();
});

test('once (lessons, tests): Try again after a graded answer is practice; only the first answer is reported', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say', true);
  await attempt(view);
  expect(view.getByText('● Try again')).toBeTruthy();
  expect(view.getByText('Practice: your first answer is the one that counts.')).toBeTruthy();
  mockEvaluation = graded(true);
  await attempt(view);
  expect(view.getByText(/^1 of 1 right/)).toBeTruthy(); // the practice result is shown...
  expect(onResult).toHaveBeenCalledTimes(1); // ...but never reported
  expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'wrong' }));
  mockEvaluation = { kind: 'retry', reason: 'silence' };
  await attempt(view);
  expect(onResult).toHaveBeenCalledTimes(1); // an unclear practice attempt isn't counted either
});

test('once: "try again" (unclear) still lets the learner record again', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = { kind: 'retry', reason: 'silence' };
  const view = await screen('say', true);
  await attempt(view);
  expect(view.getByLabelText('Record')).toBeTruthy();
});


test('leaving the panel stops any voice still speaking', async () => {
  const voice = jest.requireMock('../../src/speech/voice');
  const view = await screen('say');
  await view.unmount();
  expect(voice.stopSpeaking).toHaveBeenCalled();
});

test('a voice that never starts explains silent mode and volume instead of loading forever', async () => {
  const { VoiceDidNotStart } = jest.requireMock('../../src/speech/voice');
  mockSpeakModel.mockRejectedValueOnce(new VoiceDidNotStart());
  const view = await screen('say');
  await fireEvent.press(view.getByText('▶ Native'));
  expect(await view.findByText(/volume/)).toBeTruthy();
  expect(view.getByText('▶ Native')).toBeTruthy();
});

test('🐢 plays the native voice slowly', async () => {
  const view = await screen('say');
  await fireEvent.press(view.getByLabelText('Play slowly'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('妈', 'mandarin', { slow: true });
});


test('every graded attempt is recorded for weak-spot tracking', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false); // tone 1 said as tone 3
  const view = await screen('say');
  await attempt(view);
  expect(mockRecordAttempt).toHaveBeenCalledWith('mandarin', expect.objectContaining({
    mistakes: [{ kind: 'tone', expected: '1', heard: '3' }],
  }));
});

describe('Answer it your way (answers)', () => {
  const { buildItems } = jest.requireActual('../../src/content/practice');
  const { analyzeAttempt } = jest.requireMock('../../src/feedback/analyze');
  const [example, britain] = buildItems('mandarin', [
    { id: 'a1', text: '我是美国人', roman: 'wo3 shi4 mei3 guo2 ren2', english: 'Say where you’re from' },
    { id: 'a2', text: '我是英国人', roman: 'wo3 shi4 ying1 guo2 ren2', english: '' },
  ]);
  const okSound = (heard: string): SoundOutcome => ({ ok: true, perSyllable: [...heard].map(() => ({ accuracy: 100, errorType: 'None' })), heard });
  const open = () => {
    const Host = () => <SpeakPanel item={example} answers={[example, britain]} mode="recall" onResult={onResult} />;
    return renderRouter({ index: Host }, { initialUrl: '/' });
  };
  beforeEach(() => (analyzeAttempt as jest.Mock).mockClear());

  test('shows the prompt and ideas, not the example answer', async () => {
    const view = await open();
    expect(view.getByText('Say where you’re from')).toBeTruthy();
    expect(view.getByText('Answer your way')).toBeTruthy();
    expect(view.queryByText('我是美国人')).toBeNull();
    await fireEvent.press(view.getByText('💡 Ideas'));
    expect(view.getByText(/我是英国人/)).toBeTruthy();
  });

  test('your own answer is graded against the answer you chose', async () => {
    mockSound = okSound('我是英国人');
    mockEvaluation = graded(true);
    const view = await open();
    await attempt(view);
    const [, gradedItem, , sound] = (analyzeAttempt as jest.Mock).mock.calls[0];
    expect(gradedItem.text).toBe('我是英国人');
    expect(sound.ok && sound.perSyllable.every((r: { errorType: string }) => r.errorType === 'None')).toBe(true);
    expect(view.getByText('You said: 我是英国人')).toBeTruthy();
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', tonesOnly: false }));
  });

  test('a near miss is graded against the closest answer, with the wrong character marked', async () => {
    mockSound = okSound('我是英黑人');
    mockEvaluation = graded(false);
    const view = await open();
    await attempt(view);
    expect(view.getByText('I heard: 我是英黑人')).toBeTruthy();
    expect(view.getByText('Checked against: 我是英国人')).toBeTruthy();
    expect(view.queryByText(/^You said: /)).toBeNull();
    const [, gradedItem, , sound] = (analyzeAttempt as jest.Mock).mock.calls[0];
    expect(gradedItem.text).toBe('我是英国人');
    expect(sound.perSyllable[3].errorType).toBe('Mispronunciation');
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'wrong', tonesOnly: false }));
  });

  test('an answer the app can’t check is "try again", with what it heard and an example', async () => {
    mockSound = okSound('我喜欢喝茶');
    mockEvaluation = graded(false);
    const view = await open();
    await attempt(view);
    expect(view.getByText(/I heard 我喜欢喝茶/)).toBeTruthy();
    expect(view.queryByText(/right/)).toBeNull();
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'retry', tonesOnly: false }));
  });

  test('saying nothing is "I didn’t hear you", even though the sound check makes a word up', async () => {
    mockSound = okSound('被');
    mockEvaluation = { kind: 'retry', reason: 'silence' };
    const view = await open();
    await attempt(view);
    expect(view.getByText(RETRY_COPY.silence)).toBeTruthy();
    expect(view.queryByText(/I heard/)).toBeNull();
  });

  test('a sound the check made no word of is "I didn’t hear you" too, not "I heard nothing"', async () => {
    mockSound = okSound('');
    mockEvaluation = graded(false);
    const view = await open();
    await attempt(view);
    expect(view.getByText(RETRY_COPY.silence)).toBeTruthy();
  });

  test('"2" in the raw transcript matches 两 (checkSounds has already turned it into 二)', async () => {
    const [one, two] = buildItems('mandarin', [
      { id: 'b1', text: '我有一个哥哥', roman: 'wo3 you3 yi1 ge4 ge1 ge5', english: 'Answer for you' },
      { id: 'b2', text: '我有两个哥哥', roman: 'wo3 you3 liang3 ge4 ge1 ge5', english: '' },
    ]);
    mockSound = { ...okSound('我有二个哥哥'), raw: '我有2个哥哥' } as SoundOutcome;
    mockEvaluation = graded(true);
    const Host = () => <SpeakPanel item={one} answers={[one, two]} mode="recall" onResult={onResult} />;
    const view = await renderRouter({ index: Host }, { initialUrl: '/' });
    await attempt(view);
    expect((analyzeAttempt as jest.Mock).mock.calls[0][1].text).toBe('我有两个哥哥');
  });

  test('story questions (hints off): no Ideas, and a miss never shows a correct answer', async () => {
    mockSound = okSound('上海');
    const Host = () => <SpeakPanel item={example} answers={[example, britain]} hints={false} mode="recall" onResult={onResult} />;
    const view = await renderRouter({ index: Host }, { initialUrl: '/' });
    expect(view.queryByText('💡 Ideas')).toBeNull();
    await attempt(view);
    expect(view.getByText(/I heard 上海/)).toBeTruthy();
    expect(view.queryByText(/我是/)).toBeNull();
  });

  test('sounds unavailable for another reason (e.g. dictation off) says so, not "needs internet"', async () => {
    mockSound = { ok: false, reason: 'not-allowed' };
    const view = await open();
    await attempt(view);
    expect(view.queryByText(/needs internet/)).toBeNull();
    expect(view.getByText(/Say the example instead/)).toBeTruthy();
  });

  test('offline: can’t tell which answer, so it switches to the example (never a full pass)', async () => {
    mockSound = { ok: false, reason: 'offline' };
    const view = await open();
    await attempt(view);
    expect(analyzeAttempt).not.toHaveBeenCalled();
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'retry', tonesOnly: false }));
    expect(view.getByText(/needs internet/)).toBeTruthy();
    expect(view.getAllByText('我是美国人').length).toBeGreaterThan(0); // the example is now shown
    mockEvaluation = graded(true, false);
    await attempt(view);
    const [, gradedItem] = (analyzeAttempt as jest.Mock).mock.calls[0];
    expect(gradedItem.text).toBe('我是美国人');
    expect(onResult).toHaveBeenLastCalledWith(expect.objectContaining({ outcome: 'correct', tonesOnly: true }));
  });
});

test('a graded result includes its score (daily review uses it to tell Easy from Good)', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith({ outcome: 'correct', tonesOnly: false, score: 100, hinted: false });
});

test('shadow: ▶ Both plays the native line, then your recording (one after the other)', async () => {
  const play = jest.requireMock('../../src/audio/play');
  let finishVoice: () => void = () => {};
  mockSpeakModel.mockImplementation(() => new Promise<void>((r) => { finishVoice = r; }));
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('shadow');
  finishVoice(); // the automatic first play
  await attempt(view);
  play.playUri.mockClear();
  await fireEvent.press(view.getByText('▶ Both'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('妈', 'mandarin');
  expect(play.playUri).not.toHaveBeenCalled(); // not while the voice is still speaking
  await act(async () => finishVoice());
  expect(play.playUri).toHaveBeenCalledWith('file:///rec.wav');
});

async function shadowWithResult() {
  const play = jest.requireMock('../../src/audio/play');
  const pending: (() => void)[] = [];
  mockSpeakModel.mockImplementation(() => new Promise<void>((r) => { pending.push(r); }));
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(true);
  const view = await screen('shadow');
  pending.shift()!(); // the automatic first play
  await attempt(view);
  play.playUri.mockClear();
  return { view, play, pending };
}

test('▶ Both never plays your old take into a new recording (Try again while the voice speaks)', async () => {
  const { view, play, pending } = await shadowWithResult();
  await fireEvent.press(view.getByText('▶ Both'));
  await fireEvent.press(view.getByLabelText('Record')); // starts recording
  await act(async () => pending.forEach((r) => r()));
  expect(play.playUri).not.toHaveBeenCalled();
});

test('▶ Mine during ▶ Both plays yours once, not again when the voice ends', async () => {
  const { view, play, pending } = await shadowWithResult();
  await fireEvent.press(view.getByText('▶ Both'));
  await fireEvent.press(view.getByText('▶ Mine'));
  await act(async () => pending.forEach((r) => r()));
  expect(play.playUri).toHaveBeenCalledTimes(1);
});

test('▶ Both shows ■ while playing; tapping it again stops, so your recording doesn’t play after all', async () => {
  const { view, play, pending } = await shadowWithResult();
  await fireEvent.press(view.getByText('▶ Both'));
  expect(view.getByText('■ Both')).toBeTruthy();
  await fireEvent.press(view.getByText('■ Both'));
  await act(async () => pending.forEach((r) => r()));
  expect(play.playUri).not.toHaveBeenCalled();
  expect(view.getByText('▶ Both')).toBeTruthy();
});

test('leaving the panel also stops your recording playing', async () => {
  const play = jest.requireMock('../../src/audio/play');
  play.stopPlayback.mockClear();
  const view = await screen('say');
  await view.unmount();
  expect(play.stopPlayback).toHaveBeenCalled();
});

test('each attempt is recorded for diagnostics: what was expected and what dictation heard (no audio)', async () => {
  mockLogEvent.mockClear();
  mockSound = { ok: true, perSyllable: [{ accuracy: 0, errorType: 'Mispronunciation' }], heard: '马' };
  mockEvaluation = graded(false);
  const view = await screen('say');
  await attempt(view);
  expect(mockLogEvent).toHaveBeenCalledWith('speech', expect.objectContaining({
    lang: 'mandarin', expected: '妈', heard: '马', ok: true, outcome: 'wrong',
  }));
});

test('sounds that couldn’t be checked are recorded with the reason', async () => {
  mockLogEvent.mockClear();
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = graded(true, false);
  const view = await screen('say');
  await attempt(view);
  expect(mockLogEvent).toHaveBeenCalledWith('speech', expect.objectContaining({ ok: false, reason: 'offline', outcome: 'correct' }));
});

test('a "try again" is recorded with why, so the try-again rate can be measured on the phone', async () => {
  mockLogEvent.mockClear();
  mockSound = { ok: true, perSyllable: [], heard: '妈' };
  mockEvaluation = { kind: 'retry', reason: 'unsure' };
  const view = await screen('say');
  await attempt(view);
  expect(mockLogEvent).toHaveBeenCalledWith('speech', expect.objectContaining({ outcome: 'retry', retry: 'unsure' }));
});

// Runs last: its overlapping presses leave the test renderer's act() state unusable for later tests.
test('a double tap on Stop is analysed and recorded once', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  mockRecordAttempt.mockClear();
  const view = await screen('say');
  await fireEvent.press(view.getByLabelText('Record'));
  const stop = await view.findByLabelText('Stop recording');
  await Promise.all([fireEvent.press(stop), fireEvent.press(stop)]);
  await view.findByLabelText('Record');
  expect(onResult).toHaveBeenCalledTimes(1);
  expect(mockRecordAttempt).toHaveBeenCalledTimes(1);
});
