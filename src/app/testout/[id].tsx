import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Link, router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { getUnit } from '../../content/course';
import { ExerciseRun, NEEDS_INTERNET_COPY, type RunResult } from '../../components/ExerciseRun';
import type { Exercise } from '../../lessons/session';
import { loadProfile } from '../../state/calibration';
import { fastTrackUnits } from '../../state/progress';
import { useTheme } from '../../ui/theme';

/**
 * Cantonese test-out (design §7a): say every word of a unit once, from the English.
 * All right, with sounds checked → the unit is marked done.
 */
export default function TestOut() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const unit = getUnit(id);
  const [calibrated, setCalibrated] = useState<boolean | null>(null);
  const [result, setResult] = useState<{ passed: boolean; missed: string[]; unchecked: boolean } | null>(null);
  const [exercises] = useState<Exercise[]>(() => (unit?.items ?? []).map((i) => ({ kind: 'recall', itemId: i.id })));

  useFocusEffect(useCallback(() => {
    let alive = true;
    loadProfile('cantonese').then((p) => { if (alive) setCalibrated(!!p); });
    return () => { alive = false; };
  }, []));

  if (!unit) return <Text style={{ padding: 24, color: t.text }}>Unit not found.</Text>;
  if (unit.lang !== 'cantonese') {
    return <Text style={[styles.message, { color: t.text }]}>Test-out is for Cantonese, where you may already know some words.</Text>;
  }

  const onFinish = async (results: RunResult[]) => {
    const passed = results.every((r) => r.outcome === 'correct');
    if (passed) await fastTrackUnits('cantonese', [unit.id]);
    setResult({
      passed,
      missed: results.filter((r) => r.outcome !== 'correct').map((r) => r.exercise.itemId),
      unchecked: results.some((r) => r.tonesOnly),
    });
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: `Test out: ${unit.title}` }} />
      {calibrated === false && (
        <>
          <Text style={[styles.message, { color: t.text }]}>
            Calibrate your Cantonese voice first, so the flat tones (1, 3, 6) can be told apart.
          </Text>
          <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 17, textAlign: 'center' }}>Calibrate (20 seconds)</Link>
        </>
      )}
      {calibrated && !result && (
        <>
          <Text style={{ color: t.muted, textAlign: 'center' }}>
            Say each word from the English. Get them all right and the unit is done. Needs internet, so your sounds can be checked.
          </Text>
          <ExerciseRun exercises={exercises} findItem={(i) => unit.items.find((x) => x.id === i)} onFinish={onFinish} />
        </>
      )}
      {result && (
        <>
          <Text style={[styles.done, { color: result.passed ? t.good : t.text }]}>
            {result.passed ? 'Unit marked done ✓' : 'Not quite yet'}
          </Text>
          {result.unchecked && <Text style={{ color: t.text, textAlign: 'center' }}>{NEEDS_INTERNET_COPY}</Text>}
          {result.missed.length > 0 && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>
              To practise: {unit.items.filter((i) => result.missed.includes(i.id)).map((i) => i.text).join('  ')}
            </Text>
          )}
          {!result.passed && (
            <Pressable accessibilityRole="button" onPress={() => router.replace(`/unit/${unit.id}`)} style={[styles.primary, { backgroundColor: t.accent }]}>
              <Text style={styles.primaryText}>Do the unit</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.secondary}>
            <Text style={{ color: t.accent, fontSize: 17 }}>Back to course</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  message: { fontSize: 17, textAlign: 'center', lineHeight: 24, marginTop: 24, padding: 16 },
  done: { fontSize: 28, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
  secondary: { alignSelf: 'center', padding: 12 },
});
