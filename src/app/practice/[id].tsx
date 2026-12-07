import { ScrollView, StyleSheet, Text } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { getPracticeItem } from '../../content/practice';
import { SpeakPanel } from '../../components/SpeakPanel';
import { useTheme } from '../../ui/theme';

/** Free practice: one item, Say it. */
export default function SpeakScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = getPracticeItem(id);
  if (!item) return <Text style={{ padding: 24, color: t.text }}>Item not found.</Text>;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: item.english }} />
      <SpeakPanel item={item} mode="say" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: 16, paddingBottom: 48 } });
