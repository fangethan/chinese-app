import { Text } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockSpeakModel = jest.fn(async (..._a: unknown[]) => {});
const mockSpeakParts = jest.fn(async (..._a: unknown[]) => {});
jest.mock('../../src/speech/voice', () => ({
  speakModel: (...a: unknown[]) => mockSpeakModel(...a),
  speakParts: (...a: unknown[]) => mockSpeakParts(...a),
  stopSpeaking: jest.fn(),
  VoiceUnavailable: class extends Error {},
}));
let mockOutcome: 'correct' | 'wrong' = 'correct';
jest.mock('../../src/components/SpeakPanel', () => ({
  SpeakPanel: ({ item, onResult, answers }: any) => {
    const { Pressable: P, Text: T } = require('react-native');
    return <P onPress={() => onResult({ outcome: mockOutcome, tonesOnly: false })}><T>{`answer ${item.id} (${answers?.length ?? 0} accepted)`}</T></P>;
  },
}));

import StoryScreen from '../../src/app/story/[id]';
import { getStory } from '../../src/content/course';
import { loadProgress } from '../../src/state/progress';

const story = getStory('m1-s1')!;
const Stub = () => <Text>stub</Text>;
beforeEach(async () => { await AsyncStorage.clear(); mockOutcome = 'correct'; mockSpeakModel.mockClear(); mockSpeakParts.mockClear(); });

const open = () => renderRouter({ 'story/[id]': StoryScreen, index: Stub }, { initialUrl: `/story/${story.id}` });

test('listen first: the story plays sentence by sentence; words hidden until "Show words"', async () => {
  const view = await open();
  expect(await view.findByText(story.title)).toBeTruthy();
  expect(view.queryByText(story.sentences[0].text)).toBeNull();
  await fireEvent.press(view.getByText('▶ Play the story'));
  expect(mockSpeakParts).toHaveBeenCalledWith(story.sentences.map((s) => ({ text: s.text, lang: 'mandarin' })));
  await fireEvent.press(view.getByText('Show words'));
  expect(view.getByText(story.sentences[0].text)).toBeTruthy();
  expect(view.getByText('wáng míng shì měi guó rén')).toBeTruthy(); // for a beginner who can't read characters yet
  await fireEvent.press(view.getByText(story.sentences[0].text));
  expect(view.getByText(story.sentences[0].english)).toBeTruthy();
});

test('then each question is asked aloud and answered your way; the score is saved', async () => {
  const view = await open();
  await fireEvent.press(await view.findByText('Answer the questions'));
  for (let i = 0; i < story.questions.length; i++) {
    const q = story.questions[i];
    expect(await view.findByText(`answer ${q.example.id} (${q.answers.length} accepted)`)).toBeTruthy();
    expect(mockSpeakModel).toHaveBeenLastCalledWith(q.item.text, 'mandarin');
    if (i === 0) expect(view.getByText('wáng míng shì nǎ guó rén')).toBeTruthy();
    if (i === 0) mockOutcome = 'wrong'; else mockOutcome = 'correct';
    await fireEvent.press(view.getByText(/^answer /));
    await fireEvent.press(await view.findByText('Continue'));
  }
  expect(await view.findByText('75%')).toBeTruthy();
  expect((await loadProgress('mandarin')).stories[story.id]).toEqual({ score: 75 });
});
