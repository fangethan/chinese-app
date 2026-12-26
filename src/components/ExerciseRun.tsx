import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PracticeItem } from '../content/types';
import type { Exercise, Outcome } from '../lessons/session';
import { SpeakPanel, type SpeakResult } from './SpeakPanel';
import { ContinueButton } from './ContinueButton';
import { useAnswer } from '../lessons/useAnswer';
import { useTheme } from '../ui/theme';

/** `tonesOnly`: the sounds weren't checked, so it can't count as a pass in a test or placement (§7b). */
export interface RunResult { exercise: Exercise; outcome: Exclude<Outcome, 'retry'>; tonesOnly: boolean }

/** Shown when some answers were tones only: a test or placement can't count them. */
export const UNCHECKED_COPY = 'Some answers were checked for tones only, so they didn’t count. Settings → Ready for offline shows how to turn on sound checking.';

/** Runs a fixed list of exercises once each (no repetition), e.g. a stage test or placement check. */
export function ExerciseRun({ exercises, findItem, onFinish, answersFor, header }: {
  exercises: Exercise[];
  findItem: (id: string) => PracticeItem | undefined;
  onFinish: (results: RunResult[]) => void;
  /** Answer it your way: the accepted answers for an exercise's item (§7k). */
  answersFor?: (id: string) => PracticeItem[] | undefined;
  /** Shown above each exercise, remounted per exercise (e.g. a story question). */
  header?: (ex: Exercise) => ReactNode;
}) {
  const t = useTheme();
  const [index, setIndex] = useState(0);
  const { answer, onResult, reset } = useAnswer();
  const [results, setResults] = useState<RunResult[]>([]);
  const ex = exercises[index];
  const item = ex ? findItem(ex.itemId) : undefined;

  const onContinue = (answer: SpeakResult) => {
    if (!ex) return;
    const unchecked = answer.outcome === 'correct' && answer.tonesOnly;
    const outcome: RunResult['outcome'] = unchecked ? 'wrong' : (answer.outcome as RunResult['outcome']);
    const next = [...results, { exercise: ex, outcome, tonesOnly: answer.tonesOnly }];
    setResults(next);
    reset();
    if (index + 1 >= exercises.length) onFinish(next);
    else setIndex(index + 1);
  };

  if (!ex || !item) return null;
  const key = `${index}-${ex.kind}-${ex.itemId}`;
  return (
    <View style={{ gap: 14 }}>
      <Text style={[styles.count, { color: t.muted }]}>{index + 1} / {exercises.length}</Text>
      {header && <View key={`h-${key}`}>{header(ex)}</View>}
      <SpeakPanel key={key} item={item} answers={answersFor?.(ex.itemId)} hints={false} mode={ex.kind === 'recall' ? 'recall' : 'say'} onResult={onResult} once />
      <ContinueButton answer={answer} onContinue={onContinue} />
    </View>
  );
}

const styles = StyleSheet.create({
  count: { textAlign: 'center', fontWeight: '700' },
});
