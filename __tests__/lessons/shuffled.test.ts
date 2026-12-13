import { shuffled } from '../../src/lessons/shuffled';

test('shuffling keeps every item exactly once, in a new order, without changing the input', () => {
  const xs = Array.from({ length: 20 }, (_, i) => i);
  let seed = 7;
  const out = shuffled(xs, () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; });
  expect([...out].sort((a, b) => a - b)).toEqual(xs);
  expect(out).not.toEqual(xs);
  expect(xs).toEqual(Array.from({ length: 20 }, (_, i) => i));
});
