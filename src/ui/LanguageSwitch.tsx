import { StyleSheet, Text, View } from 'react-native';
import type { Language } from '../types';
import { useTheme } from './theme';
import { Tap } from './Tap';

const LABELS: Record<Language, string> = { mandarin: '普通话 Mandarin', cantonese: '粵語 Cantonese' };

export function LanguageSwitch({ value, onChange }: { value: Language; onChange: (l: Language) => void }) {
  const t = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: t.line }]}>
      {(['mandarin', 'cantonese'] as Language[]).map((l) => (
        <Tap
          key={l}
          accessibilityRole="button"
          accessibilityState={{ selected: value === l }}
          onPress={() => onChange(l)}
          style={[styles.opt, value === l && { backgroundColor: t.card }]}
        >
          <Text style={{ color: value === l ? t.text : t.muted, fontWeight: value === l ? '600' : '400' }}>{LABELS[l]}</Text>
        </Tap>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  opt: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
});
