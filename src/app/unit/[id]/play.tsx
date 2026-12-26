import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { getUnit } from '../../../content/course';
import { UnitPlayer } from '../../../components/UnitPlayer';
import { clearSession, loadSession } from '../../../lessons/savedSession';
import type { Session, UnitPart } from '../../../lessons/session';
import { useTheme } from '../../../ui/theme';

/** Plays a unit: resumes a saved lesson unless starting fresh; `?part=conversation` practises only the conversation. */
export default function PlayUnit() {
  const t = useTheme();
  const params = useLocalSearchParams<{ id: string; part?: string; fresh?: string }>();
  const unit = getUnit(params.id);
  const part: UnitPart = params.part === 'conversation' ? 'conversation' : 'all';
  const fresh = params.fresh === '1';
  // undefined = still loading the saved lesson; null = start from the beginning.
  const [initial, setInitial] = useState<Session | null | undefined>(part === 'all' && !fresh ? undefined : null);

  useEffect(() => {
    if (!unit || part !== 'all') return;
    if (fresh) { void clearSession(unit.id); return; }
    let alive = true;
    loadSession(unit).then((s) => { if (alive) setInitial(s); }).catch(() => { if (alive) setInitial(null); });
    return () => { alive = false; };
  }, [unit, part, fresh]);

  if (!unit) return <Text style={{ padding: 24, color: t.text }}>Lesson not found.</Text>;
  if (initial === undefined) {
    return <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: 'center' }}><ActivityIndicator /></View>;
  }
  return <UnitPlayer unit={unit} initial={initial ?? undefined} part={part} />;
}
