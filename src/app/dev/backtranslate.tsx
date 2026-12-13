import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { courseLines } from '../../content/checks';
import { cantoneseCode, translate } from '../../lookup/translate';
import { SecondaryButton } from '../../ui/SecondaryButton';
import { useTheme } from '../../ui/theme';

/**
 * Dev only, opened by URL (sheng://dev/backtranslate?lang=…): Apple's translator turns every course line back into
 * English, saved to Documents for scripts/pull-backtranslations.sh (sentence checks, design 2026-12-14).
 */
export default function BackTranslateScreen() {
  const t = useTheme();
  const lang = useLocalSearchParams<{ lang: string }>().lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    const from = lang === 'mandarin' ? 'zh-Hans' : (await cantoneseCode()) ?? 'zh-Hant';
    const lines = courseLines(lang);
    const results: Record<string, { text: string; apple: string }> = {};
    for (const [i, line] of lines.entries()) {
      const r = await translate(line.text, from, 'en');
      if (!r.ok) {
        setStatus(i === 0 ? 'Download the translator for this language first (Look it up → Download).' : `Stopped at ${line.id}: ${r.reason}`);
        setBusy(false);
        return;
      }
      results[line.id] = { text: line.text, apple: r.text };
      if (i % 25 === 0) setStatus(`${i + 1} of ${lines.length}`);
    }
    new File(Paths.document, `backtranslate-${lang}.json`).write(JSON.stringify(results));
    setStatus(`Done: ${lines.length} lines (${from} → en). Pull them with scripts/pull-backtranslations.sh ${lang}.`);
    setBusy(false);
  };

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Back-translate (dev)' }} />
      <Text style={{ color: t.text }}>Every {lang} course line through Apple's translator, back to English.</Text>
      <SecondaryButton label="Start" onPress={run} disabled={busy} />
      {!!status && <Text style={{ color: t.text }}>{status}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: 20, gap: 14 } });
