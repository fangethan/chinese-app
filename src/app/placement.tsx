import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Link, router, Stack, useFocusEffect } from 'expo-router';
import { getStage } from '../content/course';
import { fastTrackFrom, placementPlan } from '../lessons/stageTest';
import { ExerciseRun, NEEDS_INTERNET_COPY, type RunResult } from '../components/ExerciseRun';
import { loadProfile } from '../state/calibration';
import { fastTrackUnits } from '../state/progress';
import { useTheme } from '../ui/theme';

/** Cantonese placement: skip Stage 0 units whose sounds the learner already says right (design §7a). */
export default function Placement() {
  const t = useTheme();
  const stage = getStage('cantonese', 0);
  const [calibrated, setCalibrated] = useState<boolean | null>(null);
  const [skipped, setSkipped] = useState<string[] | null>(null);
  const [plan] = useState(() => (stage ? placementPlan(stage) : null));

  const [unchecked, setUnchecked] = useState(false);
  // Re-checked when the screen regains focus, e.g. after calibrating.
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadProfile('cantonese').then((p) => { if (alive) setCalibrated(!!p); });
    return () => { alive = false; };
  }, []));

  if (!stage || !plan) return <Text style={{ padding: 24, color: t.text }}>No placement check available.</Text>;
  const items = stage.units.flatMap((u) => u.items);

  const onFinish = async (results: RunResult[]) => {
    const tags = [...new Set(Object.values(plan.tagOf))];
    const passed = tags.filter((tag) =>
      results.filter((r) => plan.tagOf[r.exercise.itemId] === tag).every((r) => r.outcome === 'correct'));
    const units = fastTrackFrom(stage, passed);
    await fastTrackUnits('cantonese', units);
    setUnchecked(results.some((r) => r.tonesOnly));
    setSkipped(units);
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Placement check' }} />
      {calibrated === false && (
        <>
          <Text style={[styles.message, { color: t.text }]}>
            Calibrate your Cantonese voice first, so the flat tones (1, 3, 6) can be told apart.
          </Text>
          <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 17, textAlign: 'center' }}>Calibrate (20 seconds)</Link>
        </>
      )}
      {calibrated && skipped === null && (
        <>
          <Text style={{ color: t.muted, textAlign: 'center' }}>
            Say each word. Units you already get right are skipped.
          </Text>
          <ExerciseRun exercises={plan.exercises} findItem={(id) => items.find((i) => i.id === id)} onFinish={onFinish} />
        </>
      )}
      {skipped !== null && (
        <>
          <Text style={[styles.done, { color: t.good }]}>
            Skipped {skipped.length} unit{skipped.length === 1 ? '' : 's'}
          </Text>
          {skipped.length > 0 && (
            <Text style={{ color: t.text, textAlign: 'center' }}>
              {stage.units.filter((u) => skipped.includes(u.id)).map((u) => u.title).join(' · ')}
            </Text>
          )}
          {unchecked && <Text style={{ color: t.text, textAlign: 'center' }}>{NEEDS_INTERNET_COPY}</Text>}
          <Text style={{ color: t.muted, textAlign: 'center' }}>The rest are waiting for you in Stage 0.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Back to course</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  message: { fontSize: 17, textAlign: 'center', lineHeight: 24, marginTop: 24 },
  done: { fontSize: 28, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
