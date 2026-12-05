import { StyleSheet, Text, View } from 'react-native';
import type { Language, SyllableVerdict } from '../types';
import { romanizeWithTone } from '../tones/describe';
import { useTheme } from '../ui/theme';

export function SyllableRow({ lang, verdict }: { lang: Language; verdict: SyllableVerdict }) {
  const t = useTheme();
  const { char, base, tone } = verdict.syllable;
  const right = romanizeWithTone(lang, base, tone);
  const color = verdict.pass ? t.good : t.bad;
  const detected = verdict.tone.detected;
  return (
    <View
      accessible
      accessibilityLabel={`${char} ${right} ${verdict.pass ? 'correct' : 'wrong'}`}
      style={[styles.box, { borderColor: color, backgroundColor: t.card }]}
    >
      <Text style={[styles.char, { color }]}>{char}</Text>
      <Text style={[styles.roman, { color: t.text }]}>{right}</Text>
      {verdict.tone.status === 'wrong' && detected !== null && (
        <Text style={[styles.said, { color: t.bad }]}>You said {romanizeWithTone(lang, base, detected)}</Text>
      )}
      {verdict.sound && verdict.sound.errorType !== 'None' && (
        <Text style={[styles.said, { color: t.muted }]}>sound {Math.round(verdict.sound.accuracy)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', minWidth: 84, margin: 4 },
  char: { fontSize: 40, fontWeight: '600' },
  roman: { fontSize: 17, marginTop: 2 },
  said: { fontSize: 13, marginTop: 4 },
});
