import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { getPracticeItems } from '../../content/practice';
import { useLanguage } from '../../state/language';
import { LanguageSwitch } from '../../ui/LanguageSwitch';
import { useTheme } from '../../ui/theme';
import { romanizeWithTone } from '../../tones/describe';

export default function FreePractice() {
  const t = useTheme();
  const [lang, setLang] = useLanguage();
  const items = getPracticeItems(lang);

  return (
    <FlatList
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.list}
      data={items}
      keyExtractor={(i) => i.id}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 8 }}>
          <Stack.Screen options={{ title: 'Free practice' }} />
          <LanguageSwitch value={lang} onChange={setLang} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: 14, borderWidth: 1 },
  hanzi: { fontSize: 30, minWidth: 72 },
});
