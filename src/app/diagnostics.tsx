import { useCallback, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { clearLog, formatReport, loadLog, summarize, type DiagEvent } from '../diagnostics/log';
import { appCodeLabel, currentUpdateState } from '../updates/updateInfo';
import { useTheme } from '../ui/theme';
import { Tap } from '../ui/Tap';

/** Settings → Diagnostics: what dictation heard, failures and crashes, kept on this phone. */
export default function DiagnosticsScreen() {
  const t = useTheme();
  const [events, setEvents] = useState<DiagEvent[] | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadLog().then((e) => { if (alive) setEvents(e); }).catch(() => { if (alive) setEvents([]); });
    return () => { alive = false; };
  }, []));
  if (!events) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  const s = summarize(events);

  const share = () => {
    void Share.share({ message: formatReport(events, { app: appCodeLabel(currentUpdateState()) }) }).catch(() => {});
  };
  const clear = async () => { await clearLog(); setEvents([]); };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Report a problem' }} />
      <Text style={{ color: t.muted, lineHeight: 22 }}>
        Kept only on this iPhone: the words you were asked and what speech recognition heard (never your recordings),
        plus voice failures and crashes. Share it to help fix false fails.
      </Text>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>
        <Text style={[styles.big, { color: t.text }]}>{s.speechChecks} speech checks</Text>
        <Text style={{ color: t.muted }}>Heard something else: {s.mismatches} · Sounds not checked: {s.notChecked}</Text>
        <Text style={{ color: t.muted }}>Your own answers not on the list yet: {s.notListed}</Text>
        <Text style={{ color: t.muted }}>Try again: {s.tryAgain} · Tone unclear: {s.unclearTone}</Text>
        <Text style={{ color: t.muted }}>Errors: {s.errors} · Crashes: {s.crashes}</Text>
      </View>
      {s.recentMismatches.length > 0 && <Text style={[styles.h, { color: t.text }]}>Heard something else</Text>}
      {s.recentMismatches.map((m, i) => (
        <Text key={`${m.t}-${i}`} style={{ color: t.text }}>{String(m.expected)} → heard {String(m.heard || '(nothing)')}</Text>
      ))}
      {s.recentProblems.length > 0 && <Text style={[styles.h, { color: t.text }]}>Problems</Text>}
      {s.recentProblems.map((e, i) => (
        <Text key={`${e.t}-${i}`} style={{ color: t.muted }}>{e.t.slice(5, 16).replace('T', ' ')} · {e.kind} · {String(e.data.where ?? e.data.error ?? e.data.message ?? '')}</Text>
      ))}
      <View style={styles.row}>
        <Tap accessibilityRole="button" onPress={share} style={[styles.btn, { backgroundColor: t.accent }]}>
          <Text style={[styles.btnText, { color: t.onAccent }]}>Share report</Text>
        </Tap>
        <Tap accessibilityRole="button" onPress={() => { void clear(); }} style={[styles.btn, { borderColor: t.line, borderWidth: 1 }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>Clear</Text>
        </Tap>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10, paddingBottom: 48 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  big: { fontSize: 20, fontWeight: '700' },
  h: { fontSize: 17, fontWeight: '700', marginTop: 10 },
  row: { flexDirection: 'row', gap: 12, justifyContent: 'center', marginTop: 16 },
  btn: { borderRadius: 999, paddingVertical: 12, paddingHorizontal: 24 },
  btnText: { fontWeight: '700' },
});
