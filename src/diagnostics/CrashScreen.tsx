import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { flushLog, logEvent } from './log';
import { PrimaryButton } from '../ui/PrimaryButton';
import { useTheme } from '../ui/theme';

/** Shown instead of a crash (Expo Router error boundary): records it and offers Try again. */
export function CrashScreen({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const t = useTheme();
  useEffect(() => {
    logEvent('crash', { message: error.message, stack: error.stack?.split('\n').slice(0, 4).join(' | ') });
    void flushLog().catch(() => {});
  }, [error]);
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Text style={[styles.title, { color: t.text }]}>Something went wrong</Text>
      <Text style={{ color: t.muted, textAlign: 'center', lineHeight: 22 }}>
        It’s been noted in Settings → Diagnostics. Your progress is safe.
      </Text>
      <PrimaryButton label="Try again" onPress={() => { void retry(); }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
});
