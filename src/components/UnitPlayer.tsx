import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import type { CourseUnit } from '../content/course';
import { createSession, nextExercise, recordOutcome, sessionProgress, sessionSummary, type Session, type UnitPart } from '../lessons/session';
import { clearSession, saveSession } from '../lessons/savedSession';
import type { PracticeItem } from '../content/types';
import { SpeakPanel, type SpeakResult } from './SpeakPanel';
import { ContinueButton } from './ContinueButton';
import { useAnswer } from '../lessons/useAnswer';
import { UseItExercise } from './UseItExercise';
import { markUnitDone } from '../state/progress';
import { unitAfter } from '../lessons/upNext';
import { useTheme } from '../ui/theme';
import { PrimaryButton } from '../ui/PrimaryButton';
import { Tap } from '../ui/Tap';

const KIND_LABEL = { say: 'Say it', recall: 'Recall it', shadow: 'Shadow it', use: 'Use it' } as const;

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
  const [session, setSession] = useState<Session>(() => initial ?? createSession(unit, { part }));
  /** The last exercise's item, for ◀ Previous (practice only). */
  const [previous, setPrevious] = useState<PracticeItem | null>(null);
  const [lookingBack, setLookingBack] = useState(false);
  /** The current exercise is recording or checking: no looking back meanwhile (one microphone at a time). */
  const [busy, setBusy] = useState(false);
  // A course lesson saves its place; weak-spot drills (onComplete given) and conversation practice don't.
  const saves = part === 'all' && !onComplete;
  // Unclear attempts don't count, but an item the checker can never judge mustn't block the unit.
  const { answer, onResult: answerResult, reset } = useAnswer();
  const [finished, setFinished] = useState(false);
  const exercise = nextExercise(session);
  const progress = sessionProgress(session);
  const item = exercise
    ? [...unit.items, ...unit.phrases, ...unit.dialogue.map((l) => l.item)].find((i) => i.id === exercise.itemId)
    : undefined;

  const onResult = (r: SpeakResult) => { if (exercise) answerResult(r); };

  const onContinue = (answer: SpeakResult) => {
    if (!exercise) return;
    const next = recordOutcome(session, exercise, answer.outcome, answer.tonesOnly);
    setSession(next);
    reset();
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
        {/* Only scenarios list the lessons they need, so `requires` marks a scenario (opened from Practice). */}
        <PrimaryButton label={unit.requires ? 'Back to Practice' : 'Back to the lesson'} onPress={() => router.back()} />
      </ScrollView>
    );
  }

  if (finished || !exercise || !item) {
    const sum = sessionSummary(session);
    const byId = (ids: string[]) => unit.items.filter((i) => ids.includes(i.id));
    const after = unitAfter(unit);
    return (
      <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
        <Stack.Screen options={{ title: unit.title }} />
        <Text style={[styles.done, { color: t.good }]}>Lesson complete ✓</Text>
        <Text style={{ color: t.text, textAlign: 'center', fontSize: 17 }}>
          You got {sum.done.length} of {unit.items.length} right from memory.
        </Text>
        {sum.struggling.length > 0 && (
          <Text style={{ color: t.text, textAlign: 'center' }}>
            To practise again: {byId(sum.struggling).map((i) => i.text).join('  ')} (they’ll come back in review)
          </Text>
        )}
        {sum.tonesOnly.length > 0 && (
          <Text style={{ color: t.muted, textAlign: 'center' }}>Some passes were tones only (sounds weren’t checked).</Text>
        )}
        <Text style={{ color: t.muted, textAlign: 'center' }}>These words now come back in Daily review.</Text>
        {onComplete ? (
          <PrimaryButton label="Back to course" onPress={() => router.back()} />
        ) : (
          <>
            {after && <PrimaryButton label={`Next lesson: ${after.title}`} onPress={() => router.replace(`/unit/${after.id}`)} />}
            <Tap accessibilityRole="button" onPress={() => router.dismissTo('/')} style={{ alignSelf: 'center', padding: 10 }}>
              <Text style={{ color: t.accent, fontSize: 16 }}>Back to course</Text>
            </Tap>
          </>
        )}
      </ScrollView>
    );
  }

  const key = `${session.step}-${exercise.kind}-${exercise.itemId}`;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: unit.title }} />
      <View style={styles.progress}>
        <View style={[styles.bar, { backgroundColor: t.line }]}>
          <View style={[styles.fill, { backgroundColor: t.accent, width: `${(progress.answered / progress.needed) * 100}%` }]} />
        </View>
        <Text style={[styles.count, { color: t.muted }]}>{progress.answered + 1} / {progress.needed}</Text>
      </View>
      {lookingBack && previous && (
        <View style={{ gap: 14 }}>
          <Text style={[styles.kind, { color: t.muted }]}>Looking back · practice only</Text>
          <SpeakPanel key={`back-${session.step}`} item={previous} mode="say" />
          <PrimaryButton label="Back to the lesson" onPress={() => setLookingBack(false)} />
        </View>
      )}
      {/* Hidden, not unmounted, while looking back: an answer already given stays as it was. */}
      <View style={lookingBack ? styles.hidden : styles.exercise}>
      {/* Not when it would show the word being asked right now (a peek at the answer). While recording it can't be
          used (one microphone) but keeps its space, so the Stop button doesn't jump up under the finger. */}
      {previous && previous.id !== item.id && (
        <View pointerEvents={busy ? 'none' : 'auto'} accessibilityElementsHidden={busy}
          importantForAccessibility={busy ? 'no-hide-descendants' : 'auto'} style={busy && styles.invisible}>
          <Tap accessibilityRole="button" onPress={() => setLookingBack(true)} style={styles.back}>
            <Text style={{ color: t.accent, fontSize: 16 }}>◀ Previous</Text>
          </Tap>
        </View>
      )}
      <Text style={[styles.kind, { color: t.muted }]}>{KIND_LABEL[exercise.kind]}</Text>

      {exercise.kind === 'use'
        ? <UseItExercise key={key} unit={unit} lineId={item.id} onResult={onResult} onBusyChange={setBusy} />
        : <SpeakPanel key={key} item={item} mode={exercise.kind} onResult={onResult} onBusyChange={setBusy} once />}

      <ContinueButton answer={answer} onContinue={onContinue} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  count: { fontWeight: '700' },
  fill: { height: 8 },
  hidden: { display: 'none' },
  invisible: { opacity: 0 },
  exercise: { gap: 14 },
  back: { alignSelf: 'flex-start', paddingVertical: 4 },
  kind: { textAlign: 'center', fontSize: 14, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  done: { fontSize: 32, fontWeight: '700', textAlign: 'center', marginTop: 24 },
});
