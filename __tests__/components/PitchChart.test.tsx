import { render } from '@testing-library/react-native';
import { PitchChart } from '../../src/components/PitchChart';
import type { SyllableVerdict } from '../../src/types';

// 没 méi said flat but low: the correct (rising) tone starts 2.5 semitones below the middle, the voice at -4.
const verdict: SyllableVerdict = {
  syllable: { char: '没', base: 'mei', tone: 2 },
  tone: { expected: 2, detected: 1, status: 'wrong', confidence: 0.5,
    contour: [-4, -4, -4, -4, -4, -4, -4, -4, -4, -4], target: [-2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2.5] },
  sound: null, pass: false,
};
/** The points of each drawn line, in order: the correct tone first, then your voice. */
async function lines(calibrated: boolean): Promise<string[]> {
  const json = (await render(<PitchChart verdicts={[verdict]} width={300} calibrated={calibrated} />)).toJSON();
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as { props?: { d?: string }; children?: unknown };
    if (typeof node.props?.d === 'string') out.push(node.props.d); // a Polyline renders as a path: M x y x y ...
    walk(node.children);
  };
  walk(json);
  return out;
}
const ys = (d: string) => d.slice(1).trim().split(/[\s,]+/).map(Number).filter((_, i) => i % 2 === 1);
const firstY = (d: string) => ys(d)[0];
const lastY = (d: string) => ys(d).at(-1)!;

test('uncalibrated, only the shape is judged, so the correct tone is drawn starting where your voice starts', async () => {
  const [target, voice] = await lines(false);
  expect(firstY(target)).toBeCloseTo(firstY(voice));
  expect(lastY(target)).toBeLessThan(lastY(voice)); // ...and climbs away from the flat voice
});

test('calibrated, height counts too, so the correct tone stays at its true height', async () => {
  const [target, voice] = await lines(true);
  expect(firstY(target)).toBeLessThan(firstY(voice)); // drawn higher than the voice (smaller y)
});
