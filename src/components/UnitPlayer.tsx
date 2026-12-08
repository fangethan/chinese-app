import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import type { CourseUnit } from '../content/course';
import { createSession, nextExercise, recordOutcome, sessionProgress, sessionSummary, type Session, type UnitPart } from '../lessons/session';
import { clearSession, saveSession } from '../lessons/savedSession';
import type { PracticeItem } from '../content/types';
import { SpeakPanel, type SpeakResult } from './SpeakPanel';
import { MAX_RETRIES } from './ExerciseRun';
import { ToneIdExercise } from './ToneIdExercise';
import { UseItExercise } from './UseItExercise';
import { markUnitDone } from '../state/progress';
import { useTheme } from '../ui/theme';

const KIND_LABEL = { 'tone-id': 'Hear it', say: 'Say it', recall: 'Recall it', shadow: 'Shadow it', use: 'Use it' } as const;

/**
 * Runs one unit: exercises chosen by the session scheduler until every item is learned.
 * `onComplete` defaults to saving the unit as done in the course.
 * The whole lesson is saved after each answer so it can be resumed (design §7m); `initial` is that save.
 * `part: 'conversation'` practises only the conversation and never changes the course.
 */
export function UnitPlayer({ unit, onComplete, initial, part = 'all' }: {
  unit: CourseUnit;
  onComplete?: (summary: ReturnType<typeof sessionSummary>) => void;
  initial?: Session;
  part?: UnitPart;
}) {
  const t = useTheme();
  const [session, setSession] = useState<Session>(() => initial ?? createSession(unit, Math.random, { part }));
  /** The last exercise's item, for ◀ Previous (practice only). */
  const [previous, setPrevious] = useState<PracticeItem | null>(null);
  const [lookingBack, setLookingBack] = useState(false);
  /** The current exercise is recording or checking: no looking back meanwhile (one microphone at a time). */
  const [busy, setBusy] = useState(false);
  // A course lesson saves its place; weak-spot drills (onComplete given) and conversation practice don't.
  const saves = part === 'all' && !onComplete;
  const [answer, setAnswer] = useState<SpeakResult | null>(null);
  const [retries, setRetries] = useState(0);
  const [finished, setFinished] = useState(false);
  const exercise = nextExercise(session);
  const progress = sessionProgress(session);
  const item = exercise
    ? [...unit.items, ...unit.phrases, ...unit.dialogue.map((l) => l.item)].find((i) => i.id === exercise.itemId)
    : undefined;

  const onResult = (r: SpeakResult) => {
    if (!exercise) return;
    if (r.outcome !== 'retry') { setAnswer(r); return; }
    // Unclear attempts don't count, but an item the checker can never judge mustn't block the unit.
    const n = retries + 1;
    setRetries(n);
    if (n >= MAX_RETRIES) setAnswer({ outcome: 'wrong', tonesOnly: false });
  };

  const onContinue = () => {
    if (!exercise || !answer) return;
    const next = recordOutcome(session, exercise, answer.outcome, answer.tonesOnly);
    setSession(next);
    setAnswer(null);
    setRetries(0);
    if (item) setPrevious(item);
    setBusy(false);
    if (!nextExercise(next)) {
      setFinished(true);
      const summary = sessionSummary(next);
      if (part === 'conversation') return;
      if (saves) void clearSession(unit.id);
      if (onComplete) onComplete(summary); else void markUnitDone(unit.lang, unit.id, summary);
    } else if (saves) {
      void saveSession(next);
    }
  };

  if ((finished || !exercise || !item) && part === 'conversation') {
    return (
      <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: unit.title }} />
        <Text style={[styles.done, { color: t.good }]}>Conversation practised ✓</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>Back to the lesson</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (finished || !exercise || !item) {
    const sum = sessionSummary(session);
    const byId = (ids: string[]) => unit.items.filter((i) => ids.includes(i.id));
    return (
      <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: unit.title }} />
        <Text style={[styles.done, { color: t.good }]}>Unit complete ✓</Text>
        <Text style={{ color: t.text, textAlign: 'center', fontSize: 17 }}>
          You learned {sum.done.length} of {unit.items.length}.
        </Text>
        {sum.struggling.length > 0 && (
          <Text style={{ color: t.text, textAlign: 'center' }}>
            To practise again: {byId(sum.struggling).map((i) => i.text).join('  ')} (they’ll come back in review)
          </Text>
        )}
        {sum.tonesOnly.length > 0 && (
          <Text style={{ color: t.muted, textAlign: 'center' }}>Some passes were tones only (sounds weren’t checked).</Text>
        )}
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>{onComplete ? 'Back to course' : 'Back to the lesson'}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const key = `${session.step}-${exercise.kind}-${exercise.itemId}`;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: unit.title }} />
      <View style={[styles.bar, { backgroundColor: t.line }]}>
        <View style={[styles.fill, { backgroundColor: t.accent, width: `${(progress.finished / progress.total) * 100}%` }]} />
      </View>
      {lookingBack && previous && (
        <View style={{ gap: 14 }}>
          <Text style={[styles.kind, { color: t.muted }]}>Looking back · practice only</Text>
          <SpeakPanel key={`back-${session.step}`} item={previous} mode="say" />
          <Pressable accessibilityRole="button" onPress={() => setLookingBack(false)} style={[styles.primary, { backgroundColor: t.accent }]}>
            <Text style={styles.primaryText}>Back to the lesson</Text>
          </Pressable>
        </View>
      )}
      {/* Hidden, not unmounted, while looking back: an answer already given stays as it was. */}
      <View style={lookingBack ? styles.hidden : styles.exercise}>
      {/* Not while recording, and not when it would show the word being asked right now (a peek at the answer). */}
      {previous && !busy && previous.id !== item.id && (
        <Pressable accessibilityRole="button" onPress={() => setLookingBack(true)} style={styles.back}>
          <Text style={{ color: t.accent, fontSize: 16 }}>◀ Previous</Text>
        </Pressable>
      )}
      <Text style={[styles.kind, { color: t.muted }]}>{KIND_LABEL[exercise.kind]}</Text>

      {exercise.kind === 'tone-id'
        ? <ToneIdExercise key={key} item={item} onResult={onResult} />
        : exercise.kind === 'use'
          ? <UseItExercise key={key} unit={unit} lineId={item.id} onResult={onResult} onBusyChange={setBusy} />
          : <SpeakPanel key={key} item={item} mode={exercise.kind} onResult={onResult} onBusyChange={setBusy} once />}

      {answer && (
        <Pressable accessibilityRole="button" onPress={onContinue} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>Continue</Text>
        </Pressable>
      )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8 },
  hidden: { display: 'none' },
  exercise: { gap: 14 },
  back: { alignSelf: 'flex-start', paddingVertical: 4 },
  kind: { textAlign: 'center', fontSize: 14, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  done: { fontSize: 32, fontWeight: '700', textAlign: 'center', marginTop: 24 },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
