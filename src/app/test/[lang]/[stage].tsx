import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { getStage } from '../../../content/course';
import { buildStageTest, scoreTest } from '../../../lessons/stageTest';
import { ExerciseRun, NEEDS_INTERNET_COPY, type RunResult } from '../../../components/ExerciseRun';
import { PASS_MARK, recordStageTest } from '../../../state/progress';
import { useTheme } from '../../../ui/theme';
import type { Language } from '../../../types';
import { PrimaryButton } from '../../../ui/PrimaryButton';

/** Stage test: each exercise once; 80% opens the next stage (design §7g). */
export default function StageTest() {
  const t = useTheme();
  const params = useLocalSearchParams<{ lang: string; stage: string }>();
  const lang: Language = params.lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const stage = getStage(lang, Number(params.stage));
  const [exercises] = useState(() => (stage ? buildStageTest(stage) : []));
  const [result, setResult] = useState<{ score: number; missed: string[]; unchecked: boolean } | null>(null);

  if (!stage) return <Text style={{ padding: 24, color: t.text }}>Test not found.</Text>;
  const items = stage.units.flatMap((u) => [...u.items, ...u.dialogue.map((l) => l.item)]);

  const onFinish = async (results: RunResult[]) => {
    const score = scoreTest(results.map((r) => r.outcome));
    const missed = [...new Set(results.filter((r) => r.outcome !== 'correct').map((r) => r.exercise.itemId))];
    await recordStageTest(lang, stage.stage, score, missed);
    setResult({ score, missed, unchecked: results.some((r) => r.tonesOnly) });
  };

  const passed = result ? result.score >= PASS_MARK : false;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: `Stage ${stage.stage} test` }} />
      {!result && <ExerciseRun exercises={exercises} findItem={(id) => items.find((i) => i.id === id)} onFinish={onFinish} />}
      {result && (
        <>
          <Text style={[styles.score, { color: passed ? t.good : t.bad }]}>{result.score}%</Text>
          <Text style={{ color: t.text, textAlign: 'center', fontSize: 17 }}>
            {passed
              ? getStage(lang, stage.stage + 1) ? `Passed! Stage ${stage.stage + 1} is open.` : "Passed! You've finished the whole course. Keep it fresh with Daily review and Practice."
              : `You need ${PASS_MARK}% to pass. Practise the units and try again.`}
          </Text>
          {result.unchecked && <Text style={{ color: t.text, textAlign: 'center' }}>{NEEDS_INTERNET_COPY}</Text>}
          {result.missed.length > 0 && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>
              To practise: {items.filter((i) => result.missed.includes(i.id)).map((i) => i.text).join('  ')}
            </Text>
          )}
          <PrimaryButton label="Back to course" onPress={() => router.back()} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  score: { fontSize: 48, fontWeight: '700', textAlign: 'center', marginTop: 24 },
});
