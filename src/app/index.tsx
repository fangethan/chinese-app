import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { getPracticeItems } from '../content/practice';
import { useIsCalibrated } from '../state/useIsCalibrated';
import { useLanguage } from '../state/language';
import { LanguageSwitch } from '../ui/LanguageSwitch';
import { useTheme } from '../ui/theme';
import { romanizeWithTone } from '../tones/describe';

export default function PracticeList() {
  const t = useTheme();
  const [lang, setLang] = useLanguage();
  const calibrated = useIsCalibrated(lang);
  const items = getPracticeItems(lang);

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.list}
      data={items}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 8 }}>
          <LanguageSwitch value={lang} onChange={setLang} />
          {!calibrated && (
            <Link href={`/calibrate?lang=${lang}`} asChild>
              <Pressable style={StyleSheet.flatten([styles.banner, { backgroundColor: t.card, borderColor: t.accent }])}>
                <Text style={{ color: t.text, fontWeight: '600' }}>Calibrate your voice</Text>
                <Text style={{ color: t.muted, marginTop: 2 }}>
                  {lang === 'cantonese'
                    ? 'Needed to tell Cantonese level tones (1, 3, 6) apart. Takes 20 seconds.'
                    : 'Makes tone checking more accurate. Takes 20 seconds.'}
                </Text>
              </Pressable>
            </Link>
          )}
          <Link href="/settings" style={{ color: t.accent, alignSelf: 'flex-end' }}>Settings</Link>
          {__DEV__ && (
            <Link href="/dev/strictness" style={{ color: t.muted, alignSelf: 'flex-end' }}>Strictness check (dev)</Link>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => router.push(`/practice/${item.id}`)}
          style={({ pressed }) => [styles.row, { backgroundColor: t.card, borderColor: t.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.hanzi, { color: t.text }]}>{item.text}</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontSize: 16 }}>
              {item.syllables.map((s) => romanizeWithTone(lang, s.base, s.tone)).join(' ')}
            </Text>
            <Text style={{ color: t.muted, marginTop: 2 }}>{item.english}</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  banner: { borderWidth: 1.5, borderRadius: 14, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: 14, borderWidth: 1 },
  hanzi: { fontSize: 30, minWidth: 72 },
});
