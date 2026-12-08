import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SpeakPanel } from '../../components/SpeakPanel';
import { shadowLines, shuffled } from '../../shadow/material';
import { stopSpeaking } from '../../speech/voice';
import { useProgress } from '../../state/progress';
import { useTheme } from '../../ui/theme';
import type { Language } from '../../types';
import type { PracticeItem } from '../../content/types';

/** Shadowing (design §7p): hear a learned line, say it straight after, compare. Practice only. */
export default function ShadowScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ lang: string }>();
  const lang: Language = params.lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const progress = useProgress(lang);
  const lines = useMemo(() => (progress ? shadowLines(lang, progress) : null), [lang, progress]);
  const [order, setOrder] = useState<PracticeItem[] | null>(null);
  const [index, setIndex] = useState(0);
  /** Bumped by Shuffle so the line on screen always starts afresh, even if it's the same line. */
  const [round, setRound] = useState(0);
  const list = order ?? lines;

  if (!list) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (list.length === 0) {
    return (
      <View style={[styles.page, { backgroundColor: t.bg }]}>
        <Stack.Screen options={{ title: 'Shadowing' }} />
        <Text style={[styles.message, { color: t.text }]}>Finish a lesson first: its words, phrases and conversations become lines to shadow.</Text>
      </View>
    );
  }

  const go = (i: number) => { stopSpeaking(); setIndex(i); };
  const at = Math.min(index, list.length - 1);
  const item = list[at];
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Shadowing' }} />
      <Text style={{ color: t.muted, textAlign: 'center' }}>Listen, then say it straight after. ▶ Both compares you with the voice.</Text>
      <Text style={[styles.count, { color: t.muted }]}>{at + 1} / {list.length}</Text>
      <SpeakPanel key={`${round}-${at}-${item.id}`} item={item} mode="shadow" />
      <View style={styles.row}>
        <Nav label="◀ Previous" disabled={index === 0} onPress={() => go(index - 1)} />
        <Nav label="Shuffle" onPress={() => { stopSpeaking(); setOrder(shuffled(list)); setIndex(0); setRound((r) => r + 1); }} />
        <Nav label="Next ▶" disabled={index >= list.length - 1} onPress={() => go(index + 1)} />
      </View>
    </ScrollView>
  );
}

function Nav({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.nav, { borderColor: t.line, backgroundColor: t.card, opacity: disabled ? 0.4 : 1 }]}>
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48, flexGrow: 1 },
  count: { textAlign: 'center', fontWeight: '700' },
  message: { fontSize: 17, textAlign: 'center', lineHeight: 24, marginTop: 24 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  nav: { borderWidth: 1, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
});
