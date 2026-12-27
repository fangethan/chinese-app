import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { onTranslateTask } from 'expo-translate-text';
import { courseLines } from '../../content/checks';
import { cantoneseCode, translate, translationInstalled } from '../../lookup/translate';
import type { Language } from '../../types';
import { useTheme } from '../../ui/theme';

/**
 * Dev only, opened by URL (sheng://dev/backtranslate?lang=…); starts by itself, so the Mac can run it. Apple's
 * translator turns every course line back into English, to compare it with Tencent's (content-checks/). Saved to
 * Documents as it goes, with how far it is, for scripts/pull-backtranslations.sh.
 */
export default function BackTranslateScreen() {
  const t = useTheme();
  const lang = useLocalSearchParams<{ lang: string }>().lang === 'cantonese' ? 'cantonese' : 'mandarin';
  const [status, setStatus] = useState('Starting…');

  useEffect(() => { void translateAll(lang, setStatus); }, [lang]);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Back-translate (dev)' }} />
      <Text style={{ color: t.text }}>Every {lang} course line through Apple’s translator, back to English.</Text>
      <Text style={{ color: t.text }}>{status}</Text>
    </ScrollView>
  );
}

/** Lines sent at once: one at a time is several times slower. */
const BATCH = 50;

async function translateAll(lang: Language, setStatus: (status: string) => void) {
  const texts = [...new Set(courseLines(lang).map((l) => l.text))];
  const apple: Record<string, string> = {};
  const save = (status: string) => {
    setStatus(status);
    new File(Paths.document, `backtranslate-${lang}.json`).write(`${JSON.stringify({ status, apple }, null, 1)}\n`);
  };
  try {
    const from = lang === 'mandarin' ? 'zh-Hans' : (await cantoneseCode()) ?? 'zh-Hant';
    if (!(await translationInstalled(from, 'en'))) { save(`Download ${from} first (Look it up → Download).`); return; }
    for (let i = 0; i < texts.length; i += BATCH) {
      save(`${i} of ${texts.length}`);
      const batch = texts.slice(i, i + BATCH);
      const all = await onTranslateTask({ input: batch, sourceLangCode: from, targetLangCode: 'en' }).catch(() => null);
      for (const [j, text] of batch.entries()) {
        // One line it can't do fails them all: then one by one, leaving out only that line.
        const one = all ? { ok: true as const, text: (all.translatedTexts as string[])[j] } : await translate(text, from, 'en');
        if (one.ok) apple[text] = one.text;
      }
    }
    save(`Done: ${Object.keys(apple).length} of ${texts.length} lines (${from} → en).`);
  } catch (e) {
    save(`Couldn’t finish: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const styles = StyleSheet.create({ page: { padding: 20, gap: 14 } });
