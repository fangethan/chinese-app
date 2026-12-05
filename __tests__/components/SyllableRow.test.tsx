import { render, screen } from '@testing-library/react-native';
import { SyllableRow } from '../../src/components/SyllableRow';
import type { SyllableVerdict } from '../../src/types';

const verdict = (pass: boolean, detected: 1 | 3): SyllableVerdict => ({
  syllable: { char: '妈', base: 'ma', tone: 1 },
  tone: { expected: 1, detected, confidence: 0.6, status: pass ? 'correct' : 'wrong', contour: [], target: [] },
  sound: null,
  pass,
});

test('correct syllable shows romanisation and is labelled correct', async () => {
  await render(<SyllableRow lang="mandarin" verdict={verdict(true, 1)} />);
  expect(screen.getByText('mā')).toBeTruthy();
  expect(screen.getByLabelText('妈 mā correct')).toBeTruthy();
  expect(screen.queryByText(/You said/)).toBeNull();
});

test('wrong syllable shows what you said', async () => {
  await render(<SyllableRow lang="mandarin" verdict={verdict(false, 3)} />);
  expect(screen.getByText('You said mǎ')).toBeTruthy();
  expect(screen.getByLabelText('妈 mā wrong')).toBeTruthy();
});
