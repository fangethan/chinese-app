import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from './theme';

/** The app's main call-to-action button (Continue, Start, Back to course…). */
export function PrimaryButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.button, { backgroundColor: t.accent }]}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  label: { color: '#fff', fontWeight: '700', fontSize: 17 },
});
