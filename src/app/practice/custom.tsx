import { ScrollView, StyleSheet, Text } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { buildItems } from '../../content/practice';
import { SpeakPanel } from '../../components/SpeakPanel';
import { useTheme } from '../../ui/theme';
import type { Language } from '../../types';

/** Practise saying a word found in Look it up (scored like any other item). */
export default function CustomPractice() {
  const t = useTheme();
  const p = useLocalSearchParams<{ lang: string; text: string; roman: string; english: string }>();
  const lang: Language = p.lang === 'cantonese' ? 'cantonese' : 'mandarin';
  let item;
  try {
    [item] = buildItems(lang, [{ id: `lookup-${p.text}`, text: p.text ?? '', roman: p.roman ?? '', english: p.english ?? '' }]);
  } catch {
    item = undefined;
  }
  if (!item) return <Text style={{ padding: 24, color: t.text }}>This word can’t be practised.</Text>;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: 'Practise' }} />
      <SpeakPanel item={item} mode="say" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: 16, paddingBottom: 48 } });
