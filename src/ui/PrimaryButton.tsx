import { StyleSheet, Text } from 'react-native';
import { Tap } from './Tap';
import { useTheme } from './theme';

/** The app's main call-to-action button (Continue, Start, Back to course…). */
export function PrimaryButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={[styles.button, { backgroundColor: t.accent }]}>
      <Text style={[styles.label, { color: t.onAccent }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  button: { alignSelf: 'center', borderRadius: 999, paddingVertical: 14, paddingHorizontal: 40, marginTop: 8 },
  label: { fontWeight: '700', fontSize: 17 },
});
