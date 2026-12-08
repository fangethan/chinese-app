import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SpeakPanel, type SpeakResult } from '../../components/SpeakPanel';
import { MAX_RETRIES } from '../../components/ExerciseRun';
import { gradeFrom } from '../../review/scheduler';
import { recordReview } from '../../review/store';
import { loadReview } from '../../review/queue';
import type { DeckEntry } from '../../review/deck';
import { useTheme } from '../../ui/theme';
import type { Language } from '../../types';

/** One sitting of daily review: up to this many due words. */
const SESSION_SIZE = 20;

/** Daily review (design §6.6, §7o): due words, each said once from the English, graded by how it was said. */
export default function ReviewScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ lang: string }>();
  const lang: Language = params.lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const [queue, setQueue] = useState<DeckEntry[] | null>(null);
  const [moreDue, setMoreDue] = useState(0);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<SpeakResult | null>(null);
  const [retries, setRetries] = useState(0);
  const [missed, setMissed] = useState<DeckEntry[]>([]);
  const [done, setDone] = useState(0);

  const start = useCallback(() => {
    let alive = true;
    loadReview(lang).then(({ due }) => {
      if (!alive) return;
      setQueue(due.slice(0, SESSION_SIZE));
      setMoreDue(Math.max(0, due.length - SESSION_SIZE));
      setIndex(0); setDone(0); setMissed([]); setAnswer(null); setRetries(0);
    }).catch(() => { if (alive) setQueue([]); });
    return () => { alive = false; };
  }, [lang]);
  useEffect(start, [start]);

  if (!queue) return <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: 'center' }}><ActivityIndicator /></View>;
  const entry = queue[index];

  const onResult = (r: SpeakResult) => {
    if (r.outcome !== 'retry') { setAnswer(r); return; }
    const n = retries + 1;
    setRetries(n);
    if (n >= MAX_RETRIES) setAnswer({ outcome: 'wrong', tonesOnly: false });
  };

  const onContinue = () => {
    if (!entry || !answer) return;
    const outcome = answer.outcome === 'correct' ? 'correct' : 'wrong';
    const rating = gradeFrom({ outcome, tonesOnly: answer.tonesOnly, score: answer.score ?? 0, firstTry: retries === 0 });
    void recordReview(lang, entry.item.id, rating, new Date());
    if (outcome === 'wrong') setMissed((m) => [...m, entry]);
    setDone((d) => d + 1);
    setAnswer(null);
    setRetries(0);
    setIndex((i) => i + 1);
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Daily review' }} />
      {queue.length === 0 && (
        <>
          <Text style={[styles.big, { color: t.good }]}>All caught up ✓</Text>
          <Text style={{ color: t.muted, textAlign: 'center' }}>Nothing to review today. Words come back just before you’d forget them.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Back</Text>
          </Pressable>
        </>
      )}

      {entry && (
        <>
          <Text style={[styles.count, { color: t.muted }]}>{index + 1} / {queue.length}</Text>
          <SpeakPanel key={`${index}-${entry.item.id}`} item={entry.item} mode="recall" onResult={onResult} once />
          {answer && (
            <Pressable accessibilityRole="button" onPress={onContinue} style={[styles.primary, { backgroundColor: t.accent }]}>
              <Text style={styles.primaryText}>Continue</Text>
            </Pressable>
          )}
        </>
      )}

      {queue.length > 0 && !entry && (
        <>
          <Text style={[styles.big, { color: t.good }]}>{done} reviewed</Text>
          {missed.length > 0 && (
            <Text style={{ color: t.text, textAlign: 'center' }}>
              Coming back sooner: {missed.map((m) => m.item.text).join('  ')}
            </Text>
          )}
          {moreDue > 0 && (
            <Pressable accessibilityRole="button" onPress={start} style={[styles.primary, { backgroundColor: t.accent }]}>
              <Text style={styles.primaryText}>Review more ({moreDue} due)</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.secondary}>
            <Text style={{ color: t.accent, fontSize: 17 }}>Done</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  count: { textAlign: 'center', fontWeight: '700' },
  big: { fontSize: 32, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
  secondary: { alignSelf: 'center', padding: 12 },
});
