import { fireEvent, render } from '@testing-library/react-native';

const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => ({
  speakModel: (...a: unknown[]) => mockSpeakModel(...a),
  stopSpeaking: jest.fn(),
  VoiceUnavailable: class extends Error {},
}));

import { ToneIdExercise } from '../../src/components/ToneIdExercise';
import { buildItems } from '../../src/content/practice';

const [nihao] = buildItems('mandarin', [{ id: 'x', text: '你好', roman: 'ni3 hao3', english: 'hello' }]);
const [si3] = buildItems('cantonese', [{ id: 'y', text: '試', roman: 'si3', english: 'to try' }]);

beforeEach(() => mockSpeakModel.mockClear());

test('plays the word by itself and offers Mandarin tones 1-4 plus neutral per syllable', async () => {
  const view = await render(<ToneIdExercise item={nihao} onResult={jest.fn()} />);
  expect(mockSpeakModel).toHaveBeenCalledWith('你好', 'mandarin');
  expect(view.getAllByLabelText(/^Syllable 1 tone [1-5]$/)).toHaveLength(5);
  expect(view.getAllByLabelText(/^Syllable 2 tone [1-5]$/)).toHaveLength(5);
});

test('grades against the tones as spoken (3+3 is said 2+3): correct', async () => {
  const onResult = jest.fn();
  const view = await render(<ToneIdExercise item={nihao} onResult={onResult} />);
  await fireEvent.press(view.getByLabelText('Syllable 1 tone 2'));
  await fireEvent.press(view.getByLabelText('Syllable 2 tone 3'));
  await fireEvent.press(view.getByText('Check'));
  expect(onResult).toHaveBeenCalledWith({ outcome: 'correct', tonesOnly: false });
});

test('a wrong pick reports wrong and shows the right answer', async () => {
  const onResult = jest.fn();
  const view = await render(<ToneIdExercise item={nihao} onResult={onResult} />);
  await fireEvent.press(view.getByLabelText('Syllable 1 tone 3'));
  await fireEvent.press(view.getByLabelText('Syllable 2 tone 3'));
  await fireEvent.press(view.getByText('Check'));
  expect(onResult).toHaveBeenCalledWith({ outcome: 'wrong', tonesOnly: false });
  expect(view.getByText(/ní hǎo/)).toBeTruthy();
});

test('Cantonese offers six tones; Check waits until every syllable has a pick', async () => {
  const onResult = jest.fn();
  const view = await render(<ToneIdExercise item={si3} onResult={onResult} />);
  expect(view.getAllByLabelText(/^Syllable 1 tone [1-6]$/)).toHaveLength(6);
  await fireEvent.press(view.getByText('Check'));
  expect(onResult).not.toHaveBeenCalled();
  await fireEvent.press(view.getByLabelText('Syllable 1 tone 3'));
  await fireEvent.press(view.getByText('Check'));
  expect(onResult).toHaveBeenCalledWith({ outcome: 'correct', tonesOnly: false });
});

test('the characters stay hidden until the answer is checked (it is an ear test)', async () => {
  const view = await render(<ToneIdExercise item={si3} onResult={jest.fn()} />);
  expect(view.queryByText('試')).toBeNull();
  await fireEvent.press(view.getByLabelText('Syllable 1 tone 3'));
  await fireEvent.press(view.getByText('Check'));
  expect(view.getByText('試')).toBeTruthy();
});

test('🐢 replays the word slowly', async () => {
  const view = await render(<ToneIdExercise item={si3} onResult={jest.fn()} />);
  await fireEvent.press(view.getByLabelText('Play slowly'));
  expect(mockSpeakModel).toHaveBeenLastCalledWith('試', 'cantonese', { slow: true });
});
