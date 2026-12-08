import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { getUnit } from '../../../content/course';
import type { PracticeItem } from '../../../content/types';
import { clearSession, loadSession } from '../../../lessons/savedSession';
import { sessionProgress, type Session } from '../../../lessons/session';
import { isUnitDone, useProgress } from '../../../state/progress';
import { romanizeWithTone } from '../../../tones/describe';
import { useTheme } from '../../../ui/theme';

/** The lesson page: continue or start, and practise any part on its own (design §7m). */
export default function LessonPage() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const unit = getUnit(id);
  const progress = useProgress(unit?.lang ?? 'mandarin');
  // undefined while loading: no Start button yet, so a quick tap can't wipe a lesson in progress.
  const [saved, setSaved] = useState<Session | null | undefined>(undefined);

  useFocusEffect(useCallback(() => {
    if (!unit) return;
    let alive = true;
    loadSession(unit).then((s) => { if (alive) setSaved(s); }).catch(() => { if (alive) setSaved(null); });
    return () => { alive = false; };
  }, [unit]));

  if (!unit) return <Text style={{ padding: 24, color: t.text }}>Unit not found.</Text>;
  const done = !!progress && isUnitDone(progress, unit.id);
  const play = (q = '') => router.push(`/unit/${unit.id}/play${q}`);
  const startAgain = async () => { await clearSession(unit.id); setSaved(null); play('?fresh=1'); };
  const hasConversation = unit.dialogue.some((l) => l.speaker === 'you');
  const p = saved ? sessionProgress(saved) : null;

  const row = (i: PracticeItem) => (
    <Pressable
      key={i.id}
      accessibilityRole="button"
      onPress={() => router.push(`/practice/${i.id}`)}
      style={({ pressed }) => [styles.word, { backgroundColor: t.card, borderColor: t.line, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[styles.han, { color: t.text }]}>{i.text}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text }}>{i.spoken.map((s) => romanizeWithTone(i.lang, s.base, s.tone)).join(' ')}</Text>
        <Text style={{ color: t.muted }}>{i.english}</Text>
      </View>
      <Text style={{ color: t.accent }}>Practise ›</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: unit.title }} />
      <Text style={[styles.title, { color: t.text }]}>{unit.title}</Text>
      <Text style={{ color: t.muted, textAlign: 'center' }}>{unit.goal}</Text>
      {done && <Text style={{ color: t.good, textAlign: 'center', fontWeight: '700' }}>Done ✓</Text>}

      {saved === undefined ? null : saved && p ? (
        <>
          <Pressable accessibilityRole="button" onPress={() => play()} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Continue where you left off</Text>
          </Pressable>
          <Text style={{ color: t.muted, textAlign: 'center' }}>{p.finished} of {p.total} words through</Text>
          <Pressable accessibilityRole="button" onPress={() => { void startAgain(); }} style={styles.secondary}>
            <Text style={{ color: t.accent, fontSize: 16 }}>Start again</Text>
          </Pressable>
        </>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => play('?fresh=1')} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>{done ? 'Do it again' : 'Start'}</Text>
        </Pressable>
      )}

      {hasConversation && (
        <Pressable accessibilityRole="button" onPress={() => play('?part=conversation')} style={[styles.part, { borderColor: t.accent, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>Practise the conversation</Text>
          <Text style={{ color: t.muted, marginTop: 2 }}>Just the “Use it” part, as often as you like.</Text>
        </Pressable>
      )}

      <Text style={[styles.heading, { color: t.text }]}>Words</Text>
      <Text style={{ color: t.muted }}>Tap one to practise it on its own. This never changes your lesson.</Text>
      {unit.items.map(row)}
      {unit.phrases.length > 0 && <Text style={[styles.heading, { color: t.text }]}>Phrases</Text>}
      {unit.phrases.map(row)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10, paddingBottom: 48 },
  title: { fontSize: 26, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  heading: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  word: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12 },
  han: { fontSize: 24, fontWeight: '600', minWidth: 56 },
  part: { borderWidth: 1.5, borderRadius: 14, padding: 14 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
  secondary: { alignSelf: 'center', padding: 8 },
});
