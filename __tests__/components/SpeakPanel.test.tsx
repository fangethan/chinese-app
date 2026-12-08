import { Alert } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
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
jest.mock('../../src/audio/play', () => ({ playUri: jest.fn(), stopPlayback: jest.fn() }));
const mockSpeakParts = jest.fn(async (..._a: unknown[]) => {});
const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => {
  class VoiceUnavailable extends Error { mockLang: string; constructor(l: string) { super("no voice"); this.mockLang = l; } }
  return {
    VoiceUnavailable,
    speakParts: (...a: unknown[]) => mockSpeakParts(...a),
    speakModel: (...a: unknown[]) => mockSpeakModel(...a),
    stopSpeaking: jest.fn(),
  };
});
let mockSound: SoundOutcome = { ok: false, reason: 'offline' };
let mockEvaluation: Evaluation;
jest.mock('../../src/speech/recognize', () => ({ checkSounds: jest.fn(async () => mockSound) }));
jest.mock('../../src/feedback/analyze', () => ({ analyzeAttempt: jest.fn(() => ({ evaluation: mockEvaluation })) }));

const mockSave = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/dev/strictnessCapture', () => ({ saveStrictnessSample: (...a: unknown[]) => mockSave(...a) }));

const mockRecordAttempt = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/weakspots/store', () => ({ recordAttempt: (...a: unknown[]) => mockRecordAttempt(...a) }));

import { SpeakPanel } from '../../src/components/SpeakPanel';
import { getPracticeItem } from '../../src/content/practice';
import { resetUncheckedWarningForTests } from '../../src/feedback/uncheckedWarning';

const graded = (pass: boolean, soundChecked = true): Evaluation => ({
  kind: 'graded', score: pass ? 100 : 0, worst: pass ? null : 0, soundChecked,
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
  expect(onResult).toHaveBeenLastCalledWith({ outcome: 'correct', tonesOnly: false });
});

test('a failed syllable reports wrong', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith({ outcome: 'wrong', tonesOnly: false });
});

test('"try again" reports retry', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = { kind: 'retry', reason: 'silence' };
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith({ outcome: 'retry', tonesOnly: false });
});

test('a pass without a sound check reports correct, tones only', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = graded(true, false);
  const view = await screen('say');
  await attempt(view);
  expect(onResult).toHaveBeenLastCalledWith({ outcome: 'correct', tonesOnly: true });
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

test('shadow: plays the native voice once by itself', async () => {
  const view = await screen('shadow');
  await view.findByLabelText('Record');
  expect(mockSpeakModel).toHaveBeenCalledTimes(1);
  expect(mockSpeakModel).toHaveBeenCalledWith('妈', 'mandarin');
});

test('once (lessons, tests): after a graded answer the learner cannot re-record over it', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  mockEvaluation = graded(false);
  const view = await screen('say', true);
  await fireEvent.press(view.getByLabelText('Record'));
  await fireEvent.press(await view.findByLabelText('Stop recording'));
  await view.findByText(/^0$/);
  expect(view.queryByLabelText('Record')).toBeNull();
  expect(view.queryByText(/Try again/)).toBeNull();
  expect(onResult).toHaveBeenCalledTimes(1);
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
