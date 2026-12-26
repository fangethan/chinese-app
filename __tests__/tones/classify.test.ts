import { classifyTone, classifyTones } from '../../src/tones/classify';
import { TEMPLATES } from '../../src/tones/templates';
import { toSemitones, profileFromCalibration, profileFromContour } from '../../src/pitch/normalize';
import type { PitchFrame, SpeakerProfile, Tone, Language } from '../../src/types';

const base: SpeakerProfile = { centerHz: 200, stPerChao: 2.5, calibrated: true };

/** 30 frames (300 ms) following a Chao contour, optional jitter in semitones. */
function chaoFrames(chao: number[], p: SpeakerProfile, jitter = 0, voicedRatio = 1): PitchFrame[] {
  const n = 30;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (chao.length - 1);
    const k = Math.min(Math.floor(x), chao.length - 2);
    const c = chao.length === 1 ? chao[0] : chao[k] + (chao[k + 1] - chao[k]) * (x - k);
    const st = (c - 3) * p.stPerChao + jitter * rnd();
    const voiced = i / n < voicedRatio;
    return { t: i * 0.01 + 0.005, hz: voiced ? p.centerHz * 2 ** (st / 12) : null };
  });
}
const seg = { start: 0, end: 0.3 };

describe.each<[Language, Tone[]]>([
  ['mandarin', [1, 2, 3, 4]],
  ['cantonese', [1, 2, 3, 4, 5, 6]],
])('%s templates classify as themselves', (lang, tones) => {
  test.each(tones)('tone %d', (tone) => {
    const r = classifyTone(chaoFrames(TEMPLATES[lang][tone]!, base), seg, lang, tone, base);
    expect(r.detected).toBe(tone);
    expect(r.status).toBe('correct');
    expect(r.contour).toHaveLength(10);
    expect(r.target).toHaveLength(10);
  });
});

test('Mandarin: rising said when 3rd expected -> wrong, detected 2', () => {
  const r = classifyTone(chaoFrames([3, 5], base), seg, 'mandarin', 3, base);
  expect(r).toMatchObject({ status: 'wrong', detected: 2, expected: 3 });
});

test.each<Tone>([2, 4])('Mandarin: a flat voice is not tone %d, however hard it is to say which tone it was', (tone) => {
  for (const height of [2, 2.5, 3, 3.5, 4]) {
    expect(classifyTone(chaoFrames([height, height], base), seg, 'mandarin', tone, base).status).toBe('wrong');
  }
});

test('Mandarin short 3rd (low, no rise) still counts as 3', () => {
  const r = classifyTone(chaoFrames([2, 1, 1], base), seg, 'mandarin', 3, base);
  expect(r.detected).toBe(3);
});

test('Mandarin shape works uncalibrated on a single syllable', () => {
  for (const tone of [1, 2, 4] as Tone[]) {
    const f = chaoFrames(TEMPLATES.mandarin[tone]!, base);
    const p = profileFromContour(f);
    expect(classifyTone(f, seg, 'mandarin', tone, p).detected).toBe(tone);
  }
});

test('Cantonese level tones are told apart by height when calibrated, but neighbours pass: natural speech blurs 33 and 22', () => {
  expect(classifyTone(chaoFrames([5, 5], base), seg, 'cantonese', 6, base)).toMatchObject({ status: 'wrong', detected: 1 });
  expect(classifyTone(chaoFrames([2, 2], base), seg, 'cantonese', 1, base)).toMatchObject({ status: 'wrong', detected: 6 });
  expect(classifyTone(chaoFrames([3, 3], base), seg, 'cantonese', 6, base).status).toBe('correct');
});

test('Cantonese level tones uncalibrated -> unsure, never wrong', () => {
  const p: SpeakerProfile = { ...base, calibrated: false };
  // Level is as far as it can tell.
  for (const said of [2, 3, 5]) expect(classifyTone(chaoFrames([said, said], base), seg, 'cantonese', 6, p)).toMatchObject({ status: 'unsure', detected: 6 });
});

test('Cantonese uncalibrated: which way it went is judged, without naming a level tone', () => {
  const p: SpeakerProfile = { ...base, calibrated: false };
  expect(classifyTone(chaoFrames([3, 3], base), seg, 'cantonese', 2, p)).toMatchObject({ status: 'wrong', detected: null });
  expect(classifyTone(chaoFrames([2, 5], base), seg, 'cantonese', 6, p)).toMatchObject({ status: 'wrong', detected: 2 });
});

test('mostly unvoiced -> unsure', () => {
  const r = classifyTone(chaoFrames([5, 5], base, 0, 0.3), seg, 'mandarin', 1, base);
  expect(r.status).toBe('unsure');
});

test('jitter of ±1.5 st keeps T1 and T4 correct', () => {
  expect(classifyTone(chaoFrames([5, 5], base, 1.5), seg, 'mandarin', 1, base).status).toBe('correct');
  expect(classifyTone(chaoFrames([5, 1], base, 1.5), seg, 'mandarin', 4, base).status).toBe('correct');
});

test('octave error frames are ignored', () => {
  const f = chaoFrames([5, 5], base);
  f[10] = { ...f[10], hz: (f[10].hz as number) / 2 };
  f[11] = { ...f[11], hz: (f[11].hz as number) * 2 };
  expect(classifyTone(f, seg, 'mandarin', 1, base).status).toBe('correct');
});

test('neutral tone: correct however long it lasts, and with a light fall', () => {
  expect(classifyTone(chaoFrames([3, 2], base), { start: 0, end: 0.15 }, 'mandarin', 5, base))
    .toMatchObject({ status: 'correct', detected: 5 });
  // The app's own Slow 早上好: 上 is held ~0.3 s and falls ~7 semitones. It must pass, not ask to try again.
  expect(classifyTone(chaoFrames([5, 2], base), seg, 'mandarin', 5, base)).toMatchObject({ status: 'correct', detected: 5 });
});

test('normalisation helpers', () => {
  expect(toSemitones(400, base)).toBeCloseTo(12);
  const p = profileFromCalibration(300, 150);
  expect(p.centerHz).toBeCloseTo(Math.sqrt(300 * 150));
  expect(p.stPerChao).toBeCloseTo(3);
  expect(p.calibrated).toBe(true);
});

describe('fewer "try again"s', () => {
  test('a close call that leans to the expected tone counts as correct, not unsure', () => {
    const r = classifyTone(chaoFrames([3.95, 5], base), seg, 'mandarin', 2, base);
    expect(r).toMatchObject({ detected: 2, status: 'correct' });
  });

  test('a close call that leans the other way still passes: close enough counts', () => {
    const r = classifyTone(chaoFrames([4.05, 5], base), seg, 'mandarin', 2, base);
    expect(r).toMatchObject({ status: 'correct', detected: 2 });
  });

  test('right shape at a slightly wrong height still counts (a 1st tone a bit low, a short 4th a bit high)', () => {
    expect(classifyTone(chaoFrames([4, 4], base), seg, 'mandarin', 1, base).status).toBe('correct');
    expect(classifyTone(chaoFrames([5.2, 2.8], base), seg, 'mandarin', 4, base).status).toBe('correct');
  });

  test('a short 4th-tone fall still counts without calibration', () => {
    const f = chaoFrames([3.8, 2.2], base);
    expect(classifyTone(f, seg, 'mandarin', 4, profileFromContour(f)).status).toBe('correct');
  });

  // In Cantonese, tones less than two Chao steps apart count as near enough, unless only one of them rises; before
  // calibrating, only rising or not is judged.
  test.each<[string, Language, boolean, string]>([
    ['Mandarin', 'mandarin', true, '12 13 14 21 23 24 31 32 34 41 42 43'],
    ['Mandarin, not calibrated', 'mandarin', false, '12 13 14 21 23 24 31 32 34 41 42 43'],
    ['Cantonese', 'cantonese', true, '12 13 14 15 16 21 23 24 26 31 32 34 35 41 42 43 45 51 61 62 65'],
    ['Cantonese, not calibrated', 'cantonese', false, '12 15 21 23 24 26 32 35 42 45 51 53 54 56 62 65'],
  ])('%s: a clearly different tone is never passed', (_, lang, calibrated, pairs) => {
    for (const [said, expected] of pairs.split(' ').map((pair) => [...pair].map(Number) as Tone[])) {
      const f = chaoFrames(TEMPLATES[lang][said]!, base);
      const r = classifyTone(f, seg, lang, expected, calibrated ? base : profileFromContour(f));
      expect(`${said} for ${expected}: ${r.status === 'correct' || (r.status === 'unsure' && r.detected === expected)}`)
        .toBe(`${said} for ${expected}: false`);
    }
  });

  test('Mandarin 3rd tone whose low end goes creaky (voice drops out) still counts as 3', () => {
    expect(classifyTone(chaoFrames([2, 1, 1, 4], base, 0, 0.6), seg, 'mandarin', 3, base)).toMatchObject({ status: 'correct', detected: 3 });
    expect(classifyTone(chaoFrames([2, 1, 1, 4], base, 0, 0.4), seg, 'mandarin', 3, base).status).toBe('correct');
    const f = chaoFrames([2, 1, 1, 4], base, 0, 0.6);
    expect(classifyTone(f, seg, 'mandarin', 3, profileFromContour(f)).status).toBe('correct');
  });

  test('a 4th tone that fades out is not passed as a 3rd', () => {
    const r = classifyTone(chaoFrames([5, 1], base, 0, 0.6), seg, 'mandarin', 3, base);
    expect(r.detected).toBe(4);
    expect(r.status).not.toBe('correct');
  });
});

describe('a tone before a light syllable (native 谢谢 xièxie: the fall runs on into the light xie)', () => {
  // Measured from a native speaker's 谢谢: 谢 stays high, then the pitch falls through xie. One voiced run, split mid-fall.
  const hz = [345, 340, 335, 336, 330, 300, 278, 258, 238, 220, 206];
  const frames: PitchFrame[] = hz.map((h, i) => ({ t: 1 + i * 0.01 + 0.005, hz: h }));
  const segs = [{ start: 1, end: 1.05 }, { start: 1.05, end: 1.11 }];
  const p = profileFromContour(frames);

  test('the fall is judged across both syllables, so 谢 is a correct 4th tone', () => {
    expect(classifyTone(frames, segs[0], 'mandarin', 4, p).status).not.toBe('correct'); // alone it looks flat
    const [xie4, xie5] = classifyTones(frames, segs, 'mandarin', [4, 5], p);
    expect(xie4).toMatchObject({ status: 'correct', detected: 4 });
    expect(xie5).toMatchObject({ status: 'correct', detected: 5 });
  });

  test('also when the fall carries on through the unvoiced x between the syllables', () => {
    // Native 谢谢 with a gap: 谢 high (182→173 Hz), silence on x, xie falls 141→96 Hz.
    const gap: PitchFrame[] = [
      ...[182, 184, 186, 180, 173].map((h, i) => ({ t: 0.9 + i * 0.02, hz: h })),
      ...Array.from({ length: 20 }, (_, i) => ({ t: 1.0 + i * 0.01, hz: null })),
      ...[141, 136, 117, 108, 101, 96].map((h, i) => ({ t: 1.25 + i * 0.04, hz: h })),
    ];
    const gp = profileFromContour(gap);
    const [xie4, xie5] = classifyTones(gap, [{ start: 0.9, end: 1.0 }, { start: 1.25, end: 1.5 }], 'mandarin', [4, 5], gp);
    expect(xie4.status).toBe('correct');
    expect(xie5.status).toBe('correct');
  });

  test('a rising 4th tone is still wrong', () => {
    const rise = hz.slice().reverse().map((h, i) => ({ t: 1 + i * 0.01 + 0.005, hz: h }));
    expect(classifyTones(rise, segs, 'mandarin', [4, 5], profileFromContour(rise))[0].status).not.toBe('correct');
  });
});

describe('a slow 2nd tone that dips before it rises (a learner\'s 没 in 没关系)', () => {
  // Measured: 160 Hz, down to 144 and held, then up to 194 at the end.
  const hz = [160, 157, 152, 149, 148, 147, 151, 149, 147, 145, 144, 144, 146, 147, 152, 159, 168, 178, 189, 194];
  const f: PitchFrame[] = hz.map((h, i) => ({ t: i * 0.02 + 0.005, hz: h }));
  const s = { start: 0, end: 0.4 };
  const p = profileFromContour(f);

  test('it counts as a 2nd tone, mid-word or on its own: it rises, and that is close enough', () => {
    expect(classifyTone(f, s, 'mandarin', 2, p)).toMatchObject({ status: 'correct', detected: 2 });
    const segs = [s, { start: 0.45, end: 0.8 }];
    expect(classifyTones(f, segs, 'mandarin', [2, 1], p)[0].status).toBe('correct');
  });
  test('when a 3rd tone is asked for, the same dip-and-rise still counts', () => {
    expect(classifyTone(f, s, 'mandarin', 3, p).status).toBe('correct');
  });
});

describe('the second syllable of a word starts from where the first one ended', () => {
  /** Two syllables, 0.3 s each, from pitch in semitones above 200 Hz. */
  const word = (...syllables: number[][]): [PitchFrame[], { start: number; end: number }[]] => [
    syllables.flatMap((st, k) => st.map((x, i) => ({ t: k * 0.3 + i * 0.03 + 0.005, hz: 200 * 2 ** (x / 12) }))),
    syllables.map((_, k) => ({ start: k * 0.3, end: k * 0.3 + 0.29 })),
  ];
  const high = Array(10).fill(3);
  // Measured from a native speaker's 空前 and 花色.
  const qian = [-1.24, -3.48, -3.79, -3.73, -3.28, -3.03, -2.26, -0.91, 0.17, 1.17];
  const se = [-0.12, -1.22, -1.77, -2.47, -3.22, -3.93, -4.65, -5.37, -6.1, -7];
  const second = (st: number[], tone: Tone) => {
    const [f, segs] = word(high, st);
    return classifyTones(f, segs, 'mandarin', [1, tone], profileFromContour(f))[1];
  };

  test('a 2nd tone that comes down before it rises is right (前 in 空前)', () => {
    expect(second(qian, 2)).toMatchObject({ status: 'correct', detected: 2 });
  });
  test('a 4th tone that falls from lower down is right (色 in 花色)', () => {
    expect(second(se, 4)).toMatchObject({ status: 'correct', detected: 4 });
  });
  test('but it still has to rise, or to fall', () => {
    expect(second(high, 2).status).toBe('wrong');
    expect(second(qian, 4).status).toBe('wrong');
    expect(second(se, 2).status).toBe('wrong');
  });
});

describe('one syllable on its own, for a learner who calibrated', () => {
  /** `st`: pitch in semitones above the middle of a voice calibrated `gap` semitones from low to high. */
  const alone = (st: (number | null)[], tone: Tone, gap: number) => {
    const p = profileFromCalibration(200 * 2 ** (gap / 24), 200 / 2 ** (gap / 24));
    const f = st.map((x, i) => ({ t: i * 0.03 + 0.005, hz: x === null ? null : 200 * 2 ** (x / 12) }));
    return classifyTone(f, { start: 0, end: st.length * 0.03 - 0.01 }, 'mandarin', tone, p);
  };
  // Measured from a native speaker's 价, 对 (the voice creaks at the bottom), 颜, 茶, 来, 麻 and 马.
  const jia = [3.1, 3.1, 3.4, 3.5, 3.3, 2.9, 2.3, 1.4, 0.6, -0.3];
  const dui = [6.4, 5.7, 4.7, 3.0, 0.5, -1.3, null, null, null, null, -4.3, -3.7];
  const yan = [-1.3, -3.2, -3.3, -2.9, -2.4, -2.2, -1.2, 0.1, 1.4, 2.4];
  const cha = [-2.2, -2.9, -3.2, -3.3, -3, -2.7, -1.5, 0.3, 2.9, 4.2];
  const lai = [-1.95, -3.0, -3.5, -4.1, -4.52, -4.0, -2.6, 0.1, 3.8, 5.6];
  const ma2 = [-0.9, -3.0, -3.7, -4.0, -4.0, -3.4, -2.3, -0.9, 1.3, 3.2];
  const ma = [-3.8, -3.5, -6, -8.4, -9.1, -8.9, -8.5, -6.2, -2.8, -2.4];

  test('a clear fall is a 4th tone, even from a voice with a wide range', () => {
    expect(alone(jia, 4, 12)).toMatchObject({ status: 'correct', detected: 4 });
  });
  test('a clear rise that drops less first is a 2nd tone, whatever the range of the voice', () => {
    expect(alone(yan, 2, 8)).toMatchObject({ status: 'correct', detected: 2 });
    expect(alone(cha, 2, 8)).toMatchObject({ status: 'correct', detected: 2 });
    expect(alone(lai, 2, 16)).toMatchObject({ status: 'correct', detected: 2 });
    for (const gap of [8, 12, 16]) expect(alone(ma2, 2, gap)).toMatchObject({ status: 'correct', detected: 2 });
  });
  test('a 4th tone that ends in a creak is still a 4th tone', () => {
    expect(alone(dui, 4, 12)).toMatchObject({ status: 'correct', detected: 4 });
  });
  test('a 3rd tone, which drops well below its start, is still not a 2nd or a 4th', () => {
    expect(alone(ma, 2, 8).status).toBe('wrong');
    expect(alone(ma, 4, 12).status).not.toBe('correct');
  });
});

describe('Cantonese phrases, for a learner who calibrated', () => {
  // Measured from the Hong Kong computer voice, in semitones above the middle of its own range.
  const nei5 = [-0.92, -1.2, 0.07, -0.14, 0.01, 0.65, 1.85, 3.61, 4.41, 3.1];
  const hou2 = [2.74, 0.02, -1.21, -1.36, -0.61, 1.04, 3.15, 6.58, 8.89, 9.23];
  const mou5 = [0.03, -0.35, -0.79, -0.72, 0.69, 1.86, 3.82, 4.41, 3.63, 2.34];
  const man6 = [1.58, 1.44, 1.13, 0.93, 0.86, 0.8, 0.75, 0.48, 0.01, -0.45];
  const tai4 = [-0.53, -1.71, -3.58, -5.22, -5.7, -4.85, -4.29, -2.47, 0.2, 2.9];
  const do1 = [2.57, 2.75, 3.22, 3.78, 4.55, 5.48, 6.21, 6.6, 6.1, 6.17];
  const ze6 = [-1.72, -2.27, -2.2, -2.29, -2.65, -2.8, -2.76, -2.86, -2.82, -2.79];
  const ngan4 = [-1.44, -0.98, -0.71, -1.5, -2.07, -2.82, -3.24, -2.45, -1.93, -1.46];
  const baau1 = [-0.58, 2.67, 4.8, 5.74, 6.0, 5.58, 5.55, 5.41, 6.08, 6.03];
  /** `off`: how much higher or lower (semitones) than when calibrating it's said. `gap`: from their low to their high. */
  const say = (syllables: number[][], tones: Tone[], off = 0, gap = 7.2) => classifyTones(
    syllables.flatMap((st, k) => st.map((x, i) => ({ t: k * 0.3 + i * 0.03 + 0.005, hz: 200 * 2 ** ((x + off) / 12) }))),
    syllables.map((_, k) => ({ start: k * 0.3, end: k * 0.3 + 0.29 })),
    'cantonese', tones, profileFromCalibration(200 * 2 ** (gap / 24), 200 / 2 ** (gap / 24)),
  ).map((r) => (r.status === 'wrong' ? r.detected : 'fine'));

  test('你好, 冇問題 and 多謝 said naturally are fine, also a bit higher or lower than when calibrating', () => {
    for (const off of [-2, 0, 2]) {
      expect(say([nei5, hou2], [5, 2], off)).toEqual(['fine', 'fine']);
      expect(say([mou5, man6, tai4], [5, 6, 4], off)).toEqual(['fine', 'fine', 'fine']);
      expect(say([do1, ze6], [1, 6], off)).toEqual(['fine', 'fine']);
    }
  });
  test('a high tone said low, or a low one said high, is still wrong, and only that one', () => {
    expect(say([ze6, ze6], [1, 6])).toEqual([4, 'fine']); // low in this voice: 4 and 6 are neighbours
    expect(say([do1, do1], [1, 6])).toEqual(['fine', 1]);
  });
  test('a voice with no tune, or one that falls on every word, does not pass for a rising tone', () => {
    const flat = Array.from({ length: 10 }, () => 0), falling = flat.map((_, i) => 2 - i * 0.4);
    expect(say([flat, flat], [5, 2])).toEqual([3, 3]);
    expect(say([falling, falling], [5, 2])).not.toContain('fine');
  });
  test('a question’s rise does not pass for a level or falling tone, but a 1st tone may climb out of a low one', () => {
    const asking = Array.from({ length: 10 }, (_, i) => -3 + i * 0.7);
    for (const tone of [3, 4, 6] as Tone[]) expect(say([ze6, asking], [6, tone])[1]).not.toBe('fine');
    expect(say([ngan4, baau1], [4, 1])).toEqual(['fine', 'fine']);
  });
  test('史 on its own, low and then up late, is fine whatever the range of the voice', () => {
    const si2 = [-1.6, -1.8, -2.4, -2, -1.6, -1, 0.1, 1.5, 2.5, 3.7];
    for (const gap of [8, 12, 16]) expect(say([si2], [2], 0, gap)).toEqual(['fine']);
  });
});

test('a syllable with too little voice to judge is unsure, not wrong', () => {
  const blip = { start: 0, end: 0.06 };
  expect(classifyTone(chaoFrames([1, 1], base).slice(0, 6), blip, 'mandarin', 1, base).status).toBe('unsure');
});
