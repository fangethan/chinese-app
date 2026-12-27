import { fireEvent, render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { VoiceUnavailable } from '../../src/speech/voice';

const mockSpeak = jest.fn();
jest.mock('../../src/speech/voice', () => ({
  ...jest.requireActual('../../src/speech/voice'),
  speakModel: (...a: unknown[]) => mockSpeak(...a),
}));
const mockLog = jest.fn();
jest.mock('../../src/diagnostics/log', () => ({ logEvent: (...a: unknown[]) => mockLog(...a) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

import { LookupResult, pinyinMarks } from '../../src/components/LookupResult';

const entry = { simplified: '奶茶', traditional: '奶茶', pinyin: 'nai3 cha2', english: ['milk tea'] } as never;

test('when the iPhone has no Cantonese voice, play says so (and how to add one) instead of doing nothing', async () => {
  mockSpeak.mockRejectedValue(new VoiceUnavailable('cantonese'));
  const view = await render(<LookupResult entry={entry} saved={false} onToggleSave={() => {}} />);
  await fireEvent.press(view.getByLabelText('Play Cantonese'));
  expect(await view.findByText(/No Cantonese voice on this iPhone/)).toBeTruthy();
  expect(mockLog).toHaveBeenCalledWith('voice', expect.objectContaining({ lang: 'cantonese' }));
});

test('the web version says when it has no recording of a rare character', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'web' as typeof Platform.OS);
  mockSpeak.mockRejectedValue(new VoiceUnavailable('mandarin'));
  const view = await render(<LookupResult entry={entry} saved={false} onToggleSave={() => {}} />);
  await fireEvent.press(view.getByLabelText('Play Mandarin'));
  expect(await view.findByText(/no recording of this/)).toBeTruthy();
  os.restore();
});

test('the slow button says what it does', async () => {
  mockSpeak.mockResolvedValue(undefined);
  const view = await render(<LookupResult entry={entry} saved={false} onToggleSave={() => {}} />);
  expect(view.getAllByText('🐢 Slow')).toHaveLength(2);
  await fireEvent.press(view.getByLabelText('Play Mandarin slowly'));
  expect(mockSpeak).toHaveBeenCalledWith('奶茶', 'mandarin', { slow: true, roman: 'nai3 cha2' });
});

test('the save star says what it does', async () => {
  const view = await render(<LookupResult entry={entry} saved={false} onToggleSave={() => {}} />);
  expect(view.getByText('☆ Save')).toBeTruthy();
  await view.rerender(<LookupResult entry={entry} saved onToggleSave={() => {}} />);
  expect(view.getByText('★ Saved')).toBeTruthy();
});

test('pinyin shows the tones as they are said, like the lessons and the voice', () => {
  expect(pinyinMarks({ simplified: '洗手间', pinyin: 'xi3 shou3 jian1' })).toBe('xí shǒu jiān');
  expect(pinyinMarks({ simplified: '不要', pinyin: 'bu4 yao4' })).toBe('bú yào');
  expect(pinyinMarks({ simplified: '卡拉OK', pinyin: 'ka3 la1 O K' })).toBe('kǎ lā O K');
});
