import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { courseLines } from '../../content/checks';
import { cantoneseCode, translate } from '../../lookup/translate';
import type { Language } from '../../types';
import { useTheme } from '../../ui/theme';

/**
 * Dev only, opened by URL (sheng://dev/backtranslate?lang=…); starts by itself, so the Mac can run it. Apple's
 * translator turns every course line back into English, saved to Documents for scripts/pull-backtranslations.sh, to
 * compare it with Tencent's (content-checks/).
 */
export default function BackTranslateScreen() {
  const t = useTheme();
  const lang = useLocalSearchParams<{ lang: string }>().lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const [status, setStatus] = useState('Starting…');

  useEffect(() => {
    translateAll(lang, setStatus).catch((e: unknown) => setStatus(`Couldn’t finish: ${e instanceof Error ? e.message : String(e)}`));
  }, [lang]);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Back-translate (dev)' }} />
      <Text style={{ color: t.text }}>Every {lang} course line through Apple’s translator, back to English.</Text>
      <Text style={{ color: t.text }}>{status}</Text>
    </ScrollView>
  );
}

async function translateAll(lang: Language, setStatus: (status: string) => void) {
  const from = lang === 'mandarin' ? 'zh-Hans' : (await cantoneseCode()) ?? 'zh-Hant';
  const lines = courseLines(lang);
  const results: Record<string, { text: string; apple: string }> = {};
  const failed: string[] = [];
  for (const [i, line] of lines.entries()) {
    const r = await translate(line.text, from, 'en');
    if (!r.ok && r.reason !== 'error') {
      setStatus(`Apple’s translator can’t do this yet (${r.reason}): download the language first (Look it up → Download).`);
      return;
    }
    // A hiccup on one line skips it (left unchecked, so the gate reports it) rather than losing the whole run.
    if (r.ok) results[line.id] = { text: line.text, apple: r.text };
    else failed.push(line.id);
    if (i % 25 === 0) setStatus(`${i + 1} of ${lines.length}`);
  }
  const sorted = Object.fromEntries(Object.keys(results).sort().map((id) => [id, results[id]]));
  new File(Paths.document, `backtranslate-${lang}.json`).write(`${JSON.stringify(sorted, null, 1)}\n`);
  setStatus(`Done: ${Object.keys(results).length} lines (${from} → en), ${failed.length} failed${failed.length ? ` (${failed.slice(0, 5).join(', ')}…)` : ''}. Pull them with scripts/pull-backtranslations.sh ${lang}.`);
}

const styles = StyleSheet.create({ page: { padding: 20, gap: 14 } });
