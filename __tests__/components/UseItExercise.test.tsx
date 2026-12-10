import { fireEvent, render } from '@testing-library/react-native';

const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => ({
  speakModel: (...a: unknown[]) => mockSpeakModel(...a),
  stopSpeaking: jest.fn(),
  VoiceUnavailable: class extends Error {},
}));
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, mode, onResult, answers }: { item: { text: string }; mode: string; onResult: (r: unknown) => void; answers?: unknown[] }) => {
    const { Pressable: P, Text: T } = jest.requireActual('react-native');
    return (
      <P onPress={() => onResult({ outcome: 'correct', tonesOnly: false })}>
        <T>{`panel:${mode}:${item.text}`}</T>
        {answers && <T>{`answers:${answers.length}`}</T>}
      </P>
    );
  },
}));

import { UseItExercise } from '../../src/components/UseItExercise';
import { buildStage } from '../../src/content/course';

const stage = buildStage('mandarin', {
  stage: 9, title: 'x',
  units: [{
    id: 'z-u1', title: 't', goal: 'g', items: [{ id: 'z-1', text: '好', roman: 'hao3', english: 'good' }],
    dialogue: [
      { id: 'z-d1', speaker: 'them', text: '你好', roman: 'ni3 hao3', english: 'Hello!' },
      { id: 'z-d2', speaker: 'you', text: '你好', roman: 'ni3 hao3', english: 'Hello back' },
      { id: 'z-d3', speaker: 'them', text: '你叫什么', roman: 'ni3 jiao4 shen2 me5', english: 'What are you called?' },
      { id: 'z-d4', speaker: 'you', text: '我叫小明', roman: 'wo3 jiao4 xiao3 ming2', english: 'I’m called Xiaoming' },
      { id: 'z-d5', speaker: 'them', text: '谢谢', roman: 'xie4 xie5', english: 'Thanks' },
    ],
  }],
});
const unit = stage.units[0];

beforeEach(() => mockSpeakModel.mockClear());

test('shows the conversation so far, plays their last line, and asks for yours from the English', async () => {
  const view = await render(<UseItExercise unit={unit} lineId="z-d4" onResult={jest.fn()} />);
  expect(mockSpeakModel).toHaveBeenCalledWith('你叫什么', 'mandarin');
  expect(view.getByText('What are you called?')).toBeTruthy();
  expect(view.getByText('你叫什么')).toBeTruthy();
  expect(view.getAllByText('你好').length).toBeGreaterThan(0); // earlier lines stay visible
  expect(view.queryByText('谢谢')).toBeNull(); // nothing after your line
  expect(view.getByText('panel:recall:我叫小明')).toBeTruthy();
});

test('passes the graded result on', async () => {
  const onResult = jest.fn();
  const view = await render(<UseItExercise unit={unit} lineId="z-d2" onResult={onResult} />);
  await fireEvent.press(view.getByText('panel:recall:你好'));
  expect(onResult).toHaveBeenCalledWith({ outcome: 'correct', tonesOnly: false });
});

test('replay and slow buttons play their line', async () => {
  const view = await render(<UseItExercise unit={unit} lineId="z-d4" onResult={jest.fn()} />);
  mockSpeakModel.mockClear();
  await fireEvent.press(view.getByLabelText('Play their line slowly'));
  expect(mockSpeakModel).toHaveBeenCalledWith('你叫什么', 'mandarin', { slow: true });
});

test('an open line passes its accepted answers to the panel', async () => {
  const open = buildStage('mandarin', {
    stage: 9, title: 'x', slots: { food: [{ text: '面条', roman: 'mian4 tiao2', english: 'noodles' }, { text: '米饭', roman: 'mi3 fan4', english: 'rice' }] },
    units: [{
      id: 'o-u1', title: 't', goal: 'g', items: [{ id: 'o-1', text: '好', roman: 'hao3', english: 'good' }],
      dialogue: [
        { id: 'o-d1', speaker: 'them', text: '你想吃什么', roman: 'ni3 xiang3 chi1 shen2 me5', english: 'What would you like?' },
        { id: 'o-d2', speaker: 'you', text: '我想吃面条', roman: 'wo3 xiang3 chi1 mian4 tiao2', english: 'Say what you’d like', open: [{ text: '我想吃{food}', roman: 'wo3 xiang3 chi1 {food}' }] },
      ],
    }],
  }).units[0];
  const view = await render(<UseItExercise unit={open} lineId="o-d2" onResult={jest.fn()} />);
  expect(view.getByText('answers:2')).toBeTruthy();
  expect(view.getByText('Your turn: answer for you')).toBeTruthy();
});
