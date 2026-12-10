import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PracticeItem } from '../content/types';
import type { Tone } from '../types';
import { speakModel } from '../speech/voice';
import { romanizeWithTone } from '../tones/describe';
import { useTheme } from '../ui/theme';
import type { SpeakResult } from './SpeakPanel';

/**
 * Hear it: listen, then pick each syllable's tone. Graded against the tones as spoken
 * (Mandarin tone changes applied), because that's what the voice says.
 */
export function ToneIdExercise({ item, onResult }: { item: PracticeItem; onResult: (r: SpeakResult) => void }) {
  const t = useTheme();
  const lang = item.lang;
  const [picks, setPicks] = useState<(Tone | null)[]>(item.spoken.map(() => null));
  const [checked, setChecked] = useState<boolean | null>(null);

  useEffect(() => {
    speakModel(item.text, lang).catch(() => {});
    // play once when the exercise appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mandarin always offers the neutral tone, so its presence never gives the answer away.
  const tones: Tone[] = lang === 'cantonese' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];

  const check = () => {
    if (picks.some((p) => p === null) || checked !== null) return;
    const ok = picks.every((p, i) => p === item.spoken[i].tone);
    setChecked(ok);
    onResult({ outcome: ok ? 'correct' : 'wrong', tonesOnly: false });
  };

  const answer = item.spoken.map((s) => romanizeWithTone(lang, s.base, s.tone)).join(' ');

  return (
    <View style={styles.page}>
      <Text style={{ color: t.muted, textAlign: 'center' }}>Listen, then pick the tone{item.spoken.length > 1 ? 's' : ''}</Text>
      {/* An ear test: the characters (which a reader may know) appear only after Check. */}
      <Text style={[styles.hanzi, { color: t.text }]}>{checked === null ? '？' : item.text}</Text>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => speakModel(item.text, lang).catch(() => {})} style={[styles.again, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>▶ Hear it again</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Play slowly" onPress={() => speakModel(item.text, lang, { slow: true }).catch(() => {})} style={[styles.again, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>🐢 Slow</Text>
        </Pressable>
      </View>

      {item.spoken.map((s, i) => (
        <View key={i} style={{ gap: 8 }}>
          {item.spoken.length > 1 && <Text style={{ color: t.muted, textAlign: 'center', fontSize: 16 }}>Syllable {i + 1}</Text>}
          <View style={styles.row}>
            {tones.map((tone) => {
              const picked = picks[i] === tone;
              const isAnswer = checked !== null && s.tone === tone;
              return (
                <Pressable
                  key={tone}
                  accessibilityRole="button"
                  accessibilityLabel={`Syllable ${i + 1} tone ${tone}`}
                  disabled={checked !== null}
                  onPress={() => setPicks((p) => p.map((x, j) => (j === i ? tone : x)))}
                  style={[styles.tone, {
                    borderColor: isAnswer ? t.good : picked ? t.accent : t.line,
                    backgroundColor: picked ? t.card : t.bg,
                    borderWidth: picked || isAnswer ? 2 : 1,
                  }]}
                >
                  <Text style={{ color: t.text, fontSize: 18 }}>{romanizeWithTone(lang, s.base, tone)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      {checked === null ? (
        <Pressable accessibilityRole="button" onPress={check} style={[styles.check, { backgroundColor: t.accent, opacity: picks.every((p) => p !== null) ? 1 : 0.5 }]}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 17 }}>Check</Text>
        </Pressable>
      ) : (
        <Text style={[styles.result, { color: checked ? t.good : t.bad }]}>
          {checked ? `✓ ${answer}` : `It’s ${answer}`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 14 },
  hanzi: { fontSize: 64, textAlign: 'center' },
  again: { alignSelf: 'center', borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  tone: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, minWidth: 64, alignItems: 'center' },
  check: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 6 },
  result: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
});
