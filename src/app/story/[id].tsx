import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getStory, type StoryQuestion } from '../../content/course';
import { ExerciseRun, NEEDS_INTERNET_COPY, type RunResult } from '../../components/ExerciseRun';
import type { Exercise } from '../../lessons/session';
import { scoreTest } from '../../lessons/stageTest';
import { speakModel, speakParts } from '../../speech/voice';
import { recordStory } from '../../state/progress';
import { useTheme } from '../../ui/theme';

/** Storytime (design §7l): listen to a short story, then answer questions about it aloud. */
export default function StoryScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const story = getStory(id);
  const [step, setStep] = useState<'listen' | 'questions' | 'done'>('listen');
  const [showWords, setShowWords] = useState(false);
  const [english, setEnglish] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<{ score: number; unchecked: boolean } | null>(null);
  const [exercises] = useState<Exercise[]>(() =>
    (story?.questions ?? []).map((q) => ({ kind: 'recall', itemId: q.example.id })));

  if (!story) return <Text style={{ padding: 24, color: t.text }}>Story not found.</Text>;
  const lang = story.lang;
  const questionOf = (exampleId: string) => story.questions.find((q) => q.example.id === exampleId);

  const onFinish = async (results: RunResult[]) => {
    const score = scoreTest(results.map((r) => r.outcome));
    await recordStory(lang, story.id, score);
    setResult({ score, unchecked: results.some((r) => r.tonesOnly) });
    setStep('done');
  };

  const toggleEnglish = (sid: string) => setEnglish((prev) => {
    const next = new Set(prev);
    if (next.has(sid)) next.delete(sid); else next.add(sid);
    return next;
  });

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Storytime' }} />
      <Text style={[styles.title, { color: t.text }]}>{story.title}</Text>
      <Text style={{ color: t.muted, textAlign: 'center' }}>{story.english}</Text>

      {step === 'listen' && (
        <>
          <View style={styles.row}>
            <Btn label="▶ Play the story" onPress={() => { speakParts(story.sentences.map((s) => ({ text: s.text, lang }))).catch(() => {}); }} />
            <Btn label={showWords ? 'Hide words' : 'Show words'} onPress={() => setShowWords((v) => !v)} />
          </View>
          <Text style={{ color: t.muted, textAlign: 'center' }}>Listen first. Tap a sentence for its English.</Text>
          {story.sentences.map((s, i) => (
            <View key={s.id} style={[styles.sentence, { backgroundColor: t.card, borderColor: t.line }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Sentence ${i + 1}`} onPress={() => toggleEnglish(s.id)} style={{ flex: 1 }}>
                {showWords
                  ? <Text style={[styles.han, { color: t.text }]}>{s.text}</Text>
                  : <Text style={{ color: t.muted }}>Sentence {i + 1}</Text>}
                {english.has(s.id) && <Text style={{ color: t.muted, marginTop: 2 }}>{s.english}</Text>}
              </Pressable>
              <Btn label="▶" accessibilityLabel={`Play sentence ${i + 1}`} onPress={() => { speakModel(s.text, lang).catch(() => {}); }} />
              <Btn label="🐢" accessibilityLabel={`Play sentence ${i + 1} slowly`} onPress={() => { speakModel(s.text, lang, { slow: true }).catch(() => {}); }} />
            </View>
          ))}
          <Pressable accessibilityRole="button" onPress={() => setStep('questions')} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Answer the questions</Text>
          </Pressable>
        </>
      )}

      {step === 'questions' && (
        <ExerciseRun
          exercises={exercises}
          findItem={(eid) => questionOf(eid)?.example}
          answersFor={(eid) => questionOf(eid)?.answers}
          hints={false}
          header={(ex) => {
            const q = questionOf(ex.itemId);
            return q ? <Question q={q} /> : null;
          }}
          onFinish={onFinish}
        />
      )}

      {step === 'done' && result && (
        <>
          <Text style={[styles.score, { color: result.score >= 75 ? t.good : t.text }]}>{result.score}%</Text>
          <Text style={{ color: t.text, textAlign: 'center', fontSize: 17 }}>Story done ✓</Text>
          {result.unchecked && <Text style={{ color: t.text, textAlign: 'center' }}>{NEEDS_INTERNET_COPY}</Text>}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Back to course</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** The question, asked aloud once when it appears. */
function Question({ q }: { q: StoryQuestion }) {
  const t = useTheme();
  const lang = q.item.lang;
  useEffect(() => {
    speakModel(q.item.text, lang).catch(() => {});
    // ask once per question (ExerciseRun remounts this per exercise)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={{ gap: 8, alignItems: 'center' }}>
      <Text style={[styles.han, { color: t.text }]}>{q.item.text}</Text>
      <View style={styles.row}>
        <Btn label="▶ Ask again" onPress={() => { speakModel(q.item.text, lang).catch(() => {}); }} />
        <Btn label="🐢" accessibilityLabel="Ask slowly" onPress={() => { speakModel(q.item.text, lang, { slow: true }).catch(() => {}); }} />
      </View>
    </View>
  );
}

function Btn({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.btn, { borderColor: t.line, backgroundColor: t.card }]}>
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 48 },
  title: { fontSize: 26, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  sentence: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, padding: 12 },
  han: { fontSize: 22, fontWeight: '600' },
  btn: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  score: { fontSize: 48, fontWeight: '700', textAlign: 'center', marginTop: 16 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
