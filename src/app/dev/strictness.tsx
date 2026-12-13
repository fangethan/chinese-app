import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Stack } from 'expo-router';
import { runStrictness, type StrictnessReport } from '../../dev/runStrictness';
import type { StrictnessEntry } from '../../dev/strictnessCapture';
import { useTheme } from '../../ui/theme';
import { Tap } from '../../ui/Tap';

const ORDER = { 'slipped-through': 0, 'wrongly-failed': 1, 'not-judged': 2, ok: 3 } as const;
const LABEL = { 'slipped-through': 'Mistake passed', 'wrongly-failed': 'Correct attempt failed', 'not-judged': 'Not judged (offline)', ok: 'OK' } as const;

/** Dev only: replays saved recordings through the real checks (design §7f). */
export default function StrictnessScreen() {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [reports, setReports] = useState<StrictnessReport[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const run = async () => {
    setBusy(true); setMessage(null);
    try {
      const manifest = new File(`${Paths.document.uri.replace(/\/$/, '')}/strictness/manifest.json`);
      if (!manifest.exists) { setMessage('No saved recordings yet. Use “Save as correct” / “Save as mistake” after an attempt.'); return; }
      const entries: StrictnessEntry[] = JSON.parse(await manifest.text());
      const r = await runStrictness(entries);
      setReports([...r].sort((a, b) => ORDER[a.outcome] - ORDER[b.outcome]));
    } catch (e) {
      setMessage(`Couldn’t run: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const bad = reports?.filter((r) => r.outcome === 'slipped-through' || r.outcome === 'wrongly-failed').length ?? 0;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Strictness check' }} />
      <Tap onPress={run} disabled={busy} style={[styles.btn, { backgroundColor: t.accent }]}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Run on saved recordings</Text>}
      </Tap>
      {message && <Text style={{ color: t.text }}>{message}</Text>}
      {reports && (
        <Text style={{ color: bad ? t.bad : t.good, fontWeight: '700' }}>
          {bad ? `${bad} of ${reports.length} need attention` : `All ${reports.length} as expected`}
        </Text>
      )}
      {reports?.map((r, i) => (
        <View key={i} style={[styles.row, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: r.outcome === 'ok' ? t.good : r.outcome === 'not-judged' ? t.muted : t.bad, fontWeight: '700' }}>
            {LABEL[r.outcome]}
          </Text>
          <Text style={{ color: t.text }}>{r.entry.itemId} · expected {r.entry.expect} · {r.entry.note}</Text>
          <Text style={{ color: t.muted }}>{r.detail}{r.heard !== undefined ? ` · heard “${r.heard}”` : ''}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  btn: { borderRadius: 12, padding: 14, alignItems: 'center' },
  row: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
});
