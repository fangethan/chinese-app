import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CourseUnit } from '../content/course';
import { speakModel } from '../speech/voice';
import { useTheme } from '../ui/theme';
import { SpeakPanel, type SpeakResult } from './SpeakPanel';

/**
 * Use it: a mini-conversation. Sheng says the other person's lines; the learner answers
 * their line from the English (scored like Recall it). Design §7g step 5.
 */
export function UseItExercise({ unit, lineId, onResult, onBusyChange }: {
  unit: CourseUnit; lineId: string; onResult: (r: SpeakResult) => void; onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTheme();
  const at = unit.dialogue.findIndex((l) => l.item.id === lineId);
  const before = at > 0 ? unit.dialogue.slice(0, at) : [];
  const line = unit.dialogue[at];
  const prompt = [...before].reverse().find((l) => l.speaker === 'them');
  const lang = unit.lang;

  useEffect(() => {
    if (prompt) speakModel(prompt.item.text, lang).catch(() => {});
    // play their line once when the exercise appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!line) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: t.muted, textAlign: 'center' }}>Answer in the conversation</Text>
      {before.map((l) => (
        <View
          key={l.item.id}
          style={[styles.bubble, l.speaker === 'them'
            ? { alignSelf: 'flex-start', backgroundColor: t.card, borderColor: t.line }
            : { alignSelf: 'flex-end', backgroundColor: t.card, borderColor: t.accent }]}
        >
          <Text style={[styles.han, { color: t.text }]}>{l.item.text}</Text>
          <Text style={{ color: t.muted }}>{l.item.english}</Text>
        </View>
      ))}
      {prompt && (
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Play their line" onPress={() => speakModel(prompt.item.text, lang).catch(() => {})} style={[styles.btn, { borderColor: t.line, backgroundColor: t.card }]}>
            <Text style={{ color: t.text, fontWeight: '600' }}>▶ Hear them again</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Play their line slowly" onPress={() => speakModel(prompt.item.text, lang, { slow: true }).catch(() => {})} style={[styles.btn, { borderColor: t.line, backgroundColor: t.card }]}>
            <Text style={{ color: t.text, fontWeight: '600' }}>🐢 Slow</Text>
          </Pressable>
        </View>
      )}
      <Text style={{ color: t.muted, textAlign: 'center' }}>
        {line.answers ? 'Your turn: answer for you' : 'Your turn: say it in Chinese'}
      </Text>
      <SpeakPanel item={line.item} answers={line.answers} mode="recall" onResult={onResult} onBusyChange={onBusyChange} once />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', borderWidth: 1, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 },
  han: { fontSize: 22, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  btn: { borderWidth: 1, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
});
