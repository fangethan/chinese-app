import { StyleSheet, Text } from 'react-native';
import { Tap } from './Tap';
import { useTheme } from './theme';

/** A smaller outlined button for secondary actions (Show words, 💡 Ideas, Shuffle…). */
export function SecondaryButton({ label, onPress, disabled, accessibilityLabel }: {
  label: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string;
}) {
  const t = useTheme();
  return (
    <Tap accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} disabled={disabled}
      style={[styles.button, { borderColor: t.line, backgroundColor: t.card }]}>
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  button: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
});
