import { Alert } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Evaluation, SoundOutcome } from '../../src/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-file-system', () => ({
  File: class { async bytes() { return new Uint8Array([1]); } },
}));
let mockStart = async () => {};
jest.mock('../../src/audio/useRecorder', () => ({
  MicDenied: class extends Error {},
  useRecorder: () => ({ start: () => mockStart(), stop: async () => 'file:///rec.wav', recording: false, permission: 'granted' }),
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
jest.mock('../../src/speech/recognize', () => ({ checkSounds: jest.fn(async () => mockSound), prepareCheck: jest.fn(async () => {}) }));
jest.mock('../../src/feedback/analyze', () => ({ analyzeAttempt: jest.fn(() => ({ evaluation: mockEvaluation })) }));

const mockSave = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/dev/strictnessCapture', () => ({ saveStrictnessSample: (...a: unknown[]) => mockSave(...a) }));

import SpeakScreen from '../../src/app/practice/[id]';
import { resetUncheckedWarningForTests } from '../../src/feedback/uncheckedWarning';

const passing = (soundChecked: boolean): Extract<Evaluation, { kind: 'graded' }> => ({
  kind: 'graded', score: 100, soundChecked,
  verdicts: [{
    syllable: { char: '妈', base: 'ma', tone: 1 },
    tone: { expected: 1, detected: 1, status: 'correct', confidence: 0.9, contour: [], target: [] },
    sound: soundChecked ? { accuracy: 100, errorType: 'None' } : null,
    pass: true,
  }],
});

const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
beforeEach(() => { mockStart = async () => {}; alertSpy.mockClear(); mockSpeakParts.mockClear(); mockSpeakModel.mockReset(); resetUncheckedWarningForTests(); });

async function attempt(view: Awaited<ReturnType<typeof renderRouter>>) {
  await fireEvent.press(view.getByLabelText('Record'));
  await fireEvent.press(await view.findByLabelText('Stop recording'));
  await view.findByLabelText('Record');
}

test('unchecked pass shows tones-only label, no ✓, and one pop-up across two attempts', async () => {
  mockSound = { ok: false, reason: 'offline' };
  mockEvaluation = passing(false);
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  expect(await view.findByText('Tones only · sounds not checked')).toBeTruthy();
  expect(view.queryByText(/✓/)).toBeNull();
  expect(alertSpy).toHaveBeenCalledTimes(1);
  expect(alertSpy).toHaveBeenCalledWith(
    'Sounds not checked',
    'No internet, so HoneyTalk can only check your tones, not your sounds. This could be a false pass.',
  );
  await attempt(view);
  expect(alertSpy).toHaveBeenCalledTimes(1);
});

test('checked pass shows ✓, no label and no pop-up', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
  mockEvaluation = passing(true);
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  expect(await view.findByText(/✓/)).toBeTruthy();
  expect(view.queryByText('Tones only · sounds not checked')).toBeNull();
  expect(alertSpy).not.toHaveBeenCalled();
});

test('dev: save buttons keep the recording for the strictness test', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
  mockEvaluation = passing(true);
  const promptSpy = jest.spyOn(Alert, 'prompt').mockImplementation((_t, _m, cb: any) => cb('said ma3'));
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  await fireEvent.press(view.getByText('Save as correct'));
  expect(mockSave).toHaveBeenLastCalledWith('file:///rec.wav', 'm-ma1', 'pass', 'correct', null);
  await fireEvent.press(view.getByText('Save as mistake'));
  expect(mockSave).toHaveBeenLastCalledWith('file:///rec.wav', 'm-ma1', 'fail', 'said ma3', null);
  promptSpy.mockRestore();
});

test('while the microphone is starting, tapping again does nothing; if it cannot start, that is said', async () => {
  let fail = (_e: Error) => {};
  mockStart = jest.fn(() => new Promise<void>((_, no) => { fail = no; }));
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await fireEvent.press(view.getByLabelText('Record'));
  await fireEvent.press(view.getByLabelText('Record'));
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(view.queryByLabelText('Stop recording')).toBeNull();
  await act(async () => fail(new Error('held by a call')));
  expect(view.getByText(/The microphone didn’t start/)).toBeTruthy();
  mockStart = async () => {};
  await fireEvent.press(view.getByLabelText('Record'));
  expect(view.getByLabelText('Stop recording')).toBeTruthy();
});

test('a failed result shows what the recognizer heard', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 0, errorType: 'Mispronunciation' }], heard: '是' };
  mockEvaluation = { ...passing(true), score: 50,
    verdicts: [{ ...passing(true).verdicts[0], sound: { accuracy: 0, errorType: 'Mispronunciation' }, pass: false }] };
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  // 是 doesn't sound like it, so nothing about characters that count too.
  expect(await view.findByText('Heard as 是.')).toBeTruthy();
});

test('a sound that was only close counts, and shows what was heard', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 80, errorType: 'None' }], heard: '八' };
  const near = passing(true);
  mockEvaluation = { ...near, verdicts: [{ ...near.verdicts[0], sound: { accuracy: 80, errorType: 'None' } }] };
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  expect(await view.findByText(/1 of 1 right ✓/)).toBeTruthy();
  expect(view.getByText('Heard as 八. Characters that sound the same or close count too.')).toBeTruthy();
});

test('a passing result shows no "Heard as" line', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '马' };
  mockEvaluation = passing(true);
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  await view.findByText(/✓/);
  expect(view.queryByText(/Heard as/)).toBeNull();
});

test('a wrong attempt speaks the correction with built-in voices', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '妈' };
  const wrong = passing(true);
  mockEvaluation = { ...wrong, score: 50,
    verdicts: [{ ...wrong.verdicts[0], pass: false,
      tone: { ...wrong.verdicts[0].tone, detected: 3, status: 'wrong' } }] };
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  await view.findByText(/Not quite/);
  expect(mockSpeakParts).toHaveBeenCalledWith(expect.arrayContaining([{ text: 'Not quite.', lang: 'en' }]));
});

test('no Cantonese voice on the phone shows how to add one', async () => {
  const { VoiceUnavailable } = jest.requireMock('../../src/speech/voice');
  mockSpeakModel.mockRejectedValue(new VoiceUnavailable('mandarin'));
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await fireEvent.press(view.getByText('▶ Native'));
  expect(await view.findByText(/No Mandarin voice on this iPhone/)).toBeTruthy();
});

test('speech recognition not allowed: tones-only result explains how to allow it', async () => {
  mockSound = { ok: false, reason: 'not-allowed' };
  mockEvaluation = passing(false);
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  expect(await view.findByText('Tones only · sounds not checked')).toBeTruthy();
  expect(view.getByText(/Allow Speech Recognition for HoneyTalk/)).toBeTruthy();
});

test('a tone mistake with the right sound heard shows no "Heard as" line', async () => {
  mockSound = { ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }], heard: '马' };
  const wrong = passing(true);
  mockEvaluation = { ...wrong, score: 50,
    verdicts: [{ ...wrong.verdicts[0], pass: false,
      tone: { ...wrong.verdicts[0].tone, detected: 3, status: 'wrong' } }] };
  const view = await renderRouter({ 'practice/[id]': SpeakScreen }, { initialUrl: '/practice/m-ma1' });
  await attempt(view);
  await view.findByText(/Not quite/);
  expect(view.queryByText(/Heard as/)).toBeNull();
});
