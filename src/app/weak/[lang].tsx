import { useState } from 'react';
import { Text } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { UnitPlayer } from '../../components/UnitPlayer';
import { buildWeakSpotUnit } from '../../weakspots/drill';
import { topWeakSpots } from '../../weakspots/store';
import { useWeakSpots } from '../../weakspots/useWeakSpots';
import { useProgress } from '../../state/progress';
import { useTheme } from '../../ui/theme';
import type { CourseUnit } from '../../content/course';
import type { Language } from '../../types';

/** Practise my weak spots: a short drill built from the learner's most frequent mistakes (design §7i). */
export default function WeakSpotDrill() {
  const t = useTheme();
  const params = useLocalSearchParams<{ lang: string }>();
  const lang: Language = params.lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const counts = useWeakSpots(lang);
  const progress = useProgress(lang);
  const [unit, setUnit] = useState<CourseUnit | null | undefined>(undefined);

  if (unit === undefined && counts && progress) {
    setUnit(buildWeakSpotUnit(lang, topWeakSpots(counts, 2), progress));
  }
  if (unit === undefined) return null;
  if (!unit) {
    return (
      <>
        <Stack.Screen options={{ title: 'Weak spots' }} />
        <Text style={{ padding: 24, color: t.text }}>No weak spots to practise right now. Nice work!</Text>
      </>
    );
  }
  // The drill isn't a course unit: nothing to mark done (mistakes keep feeding the weak-spot counts).
  return <UnitPlayer unit={unit} onComplete={() => {}} />;
}
