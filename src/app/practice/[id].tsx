import { ScrollView, StyleSheet, Text } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { getCourseItem } from '../../content/course';
import { SpeakPanel } from '../../components/SpeakPanel';
import { useTheme } from '../../ui/theme';

/** Practise one item on its own (free practice, or a word from a lesson). */
export default function SpeakScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = getCourseItem(id);
  if (!item) return <Text style={{ padding: 24, color: t.text }}>Item not found.</Text>;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: item.english }} />
      <SpeakPanel item={item} mode="say" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: 16, paddingBottom: 48 } });
