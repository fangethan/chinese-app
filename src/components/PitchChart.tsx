import { View, Text, StyleSheet } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import type { SyllableVerdict } from '../types';
import { useTheme } from '../ui/theme';

const H = 140;
const RANGE = 10; // ± semitones shown

/**
 * Per syllable: dashed = correct tone shape, solid = your voice. Until the voice is calibrated the tone is judged
 * by its shape, hardly its height, so the correct tone is drawn starting where your voice starts: the gap shows
 * only what was judged (up, down, flat or dip).
 */
export function PitchChart({ verdicts, width, calibrated }: { verdicts: SyllableVerdict[]; width: number; calibrated: boolean }) {
  const t = useTheme();
  const n = verdicts.length;
  const cell = width / n;
  const y = (st: number) => H / 2 - (Math.max(-RANGE, Math.min(RANGE, st)) / RANGE) * (H / 2 - 8);
  const pts = (vals: number[], i: number) =>
    vals.map((v, k) => `${i * cell + 10 + (k / Math.max(1, vals.length - 1)) * (cell - 20)},${y(v)}`).join(' ');
  return (
    <View>
      <Svg width={width} height={H}>
        <Line x1={0} y1={H / 2} x2={width} y2={H / 2} stroke={t.line} strokeWidth={1} />
        {verdicts.map((v, i) => (
          <Line key={`d${i}`} x1={i * cell} y1={0} x2={i * cell} y2={H} stroke={i ? t.line : 'transparent'} strokeWidth={1} />
        ))}
        {verdicts.map((v, i) => (
          <Polyline key={`t${i}`} points={pts(calibrated ? v.tone.target : v.tone.target.map((x) => x - v.tone.target[0] + v.tone.contour[0]), i)} fill="none" stroke={t.target} strokeWidth={3} strokeDasharray="6,5" />
        ))}
        {verdicts.map((v, i) => (
          <Polyline key={`u${i}`} points={pts(v.tone.contour, i)} fill="none" stroke={v.pass ? t.good : t.bad} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
      <Text style={[styles.legend, { color: t.muted }]}>- - - correct tone     —— your voice</Text>
    </View>
  );
}

const styles = StyleSheet.create({ legend: { fontSize: 12, textAlign: 'center', marginTop: 4 } });
