import { applyMandarinSandhi } from '../../src/tones/sandhi';
import type { Syllable, Tone } from '../../src/types';

const s = (char: string, base: string, tone: Tone): Syllable => ({ char, base, tone });
const tones = (xs: Syllable[]) => applyMandarinSandhi(xs).map((x) => x.tone);

test('3-3 -> 2-3', () => expect(tones([s('你', 'ni', 3), s('好', 'hao', 3)])).toEqual([2, 3]));
test('3-3-3 -> 2-2-3', () => expect(tones([s('我', 'wo', 3), s('很', 'hen', 3), s('好', 'hao', 3)])).toEqual([2, 2, 3]));
test('不 before 4 -> 2', () => expect(tones([s('不', 'bu', 4), s('是', 'shi', 4)])).toEqual([2, 4]));
test('不 before 1 unchanged', () => expect(tones([s('不', 'bu', 4), s('吃', 'chi', 1)])).toEqual([4, 1]));
test('一 before 4 -> 2', () => expect(tones([s('一', 'yi', 1), s('个', 'ge', 4)])).toEqual([2, 4]));
test('一 before 1 -> 4', () => expect(tones([s('一', 'yi', 1), s('天', 'tian', 1)])).toEqual([4, 1]));
test('final 一 unchanged', () => expect(tones([s('第', 'di', 4), s('一', 'yi', 1)])).toEqual([4, 1]));
test('does not mutate input', () => {
  const input = [s('你', 'ni', 3), s('好', 'hao', 3)];
  applyMandarinSandhi(input);
  expect(input[0].tone).toBe(3);
});

test('一 keeps tone 1 when counting or in dates (yī èr sān, shí yuè yī hào)', () => {
  expect(tones([s('一', 'yi', 1), s('二', 'er', 4), s('三', 'san', 1)])).toEqual([1, 4, 1]);
  expect(tones([s('十', 'shi', 2), s('月', 'yue', 4), s('一', 'yi', 1), s('号', 'hao', 4)])).toEqual([2, 4, 1, 4]);
  expect(tones([s('星', 'xing', 1), s('期', 'qi', 1), s('一', 'yi', 1)])).toEqual([1, 1, 1]);
});
test('but changes in 一个, 一杯, 一点 (a little)', () => {
  expect(tones([s('一', 'yi', 1), s('杯', 'bei', 1)])).toEqual([4, 1]);
  expect(tones([s('一', 'yi', 1), s('点', 'dian', 3)])).toEqual([4, 3]);
});
