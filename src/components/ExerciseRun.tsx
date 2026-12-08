import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PracticeItem } from '../content/types';
import type { Exercise, Outcome } from '../lessons/session';
import { SpeakPanel, type SpeakResult } from './SpeakPanel';
import { ToneIdExercise } from './ToneIdExercise';
import { useTheme } from '../ui/theme';

/** "Try again" this many times on one exercise counts as wrong (tests, placement). */
export const MAX_RETRIES = 3;
/** `tonesOnly`: the sounds weren't checked, so it can't count as a pass in a test or placement (§7b). */
export interface RunResult { exercise: Exercise; outcome: Exclude<Outcome, 'retry'>; tonesOnly: boolean }

/** Shown when some answers were tones only: a test or placement can't count them. */
export const NEEDS_INTERNET_COPY = 'Some answers were checked for tones only (sounds weren’t checked), so they didn’t count. This check needs internet.';

/** Runs a fixed list of exercises once each (no repetition), e.g. a stage test or placement check. */
export function ExerciseRun({ exercises, findItem, onFinish, answersFor, header, hints }: {
  exercises: Exercise[];
  findItem: (id: string) => PracticeItem | undefined;
  onFinish: (results: RunResult[]) => void;
  /** Answer it your way: the accepted answers for an exercise's item (§7k). */
  answersFor?: (id: string) => PracticeItem[] | undefined;
  /** Shown above each exercise, remounted per exercise (e.g. a story question). */
  header?: (ex: Exercise) => ReactNode;
  /** Answer your way hints (💡 Ideas, example answers); off for story questions. */
  hints?: boolean;
}) {
  const t = useTheme();
  const [index, setIndex] = useState(0);
  const [retries, setRetries] = useState(0);
  const [answer, setAnswer] = useState<SpeakResult | null>(null);
  const [results, setResults] = useState<RunResult[]>([]);
  const ex = exercises[index];
  const item = ex ? findItem(ex.itemId) : undefined;

  const onResult = (r: SpeakResult) => {
    if (r.outcome !== 'retry') { setAnswer(r); return; }
    const n = retries + 1;
    setRetries(n);
    if (n >= MAX_RETRIES) setAnswer({ outcome: 'wrong', tonesOnly: false });
  };

  const onContinue = () => {
    if (!ex || !answer) return;
    const unchecked = answer.outcome === 'correct' && answer.tonesOnly;
    const outcome: RunResult['outcome'] = unchecked ? 'wrong' : (answer.outcome as RunResult['outcome']);
    const next = [...results, { exercise: ex, outcome, tonesOnly: answer.tonesOnly }];
    setResults(next);
    setAnswer(null);
    setRetries(0);
    if (index + 1 >= exercises.length) onFinish(next);
    else setIndex(index + 1);
  };

  if (!ex || !item) return null;
  const key = `${index}-${ex.kind}-${ex.itemId}`;
  return (
    <View style={{ gap: 14 }}>
      <Text style={[styles.count, { color: t.muted }]}>{index + 1} / {exercises.length}</Text>
      {header && <View key={`h-${key}`}>{header(ex)}</View>}
      {ex.kind === 'tone-id'
        ? <ToneIdExercise key={key} item={item} onResult={onResult} />
        : <SpeakPanel key={key} item={item} answers={answersFor?.(ex.itemId)} hints={hints} mode={ex.kind === 'recall' ? 'recall' : 'say'} onResult={onResult} once />}
      {answer && (
        <Pressable accessibilityRole="button" onPress={onContinue} style={[styles.primary, { backgroundColor: t.accent }]}>
          <Text style={styles.primaryText}>Continue</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  count: { textAlign: 'center', fontWeight: '700' },
  primary: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
