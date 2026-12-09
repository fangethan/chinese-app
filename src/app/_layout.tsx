import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTheme } from '../ui/theme';
import { CrashScreen } from '../diagnostics/CrashScreen';
import { startDiagnostics } from '../diagnostics/startup';

/** A crash anywhere below shows a calm screen and is recorded (Settings → Diagnostics). */
export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  const t = useTheme();
  useEffect(() => { startDiagnostics(); }, []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.bg },
        // Look it up from anywhere (design §7h).
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Look it up" onPress={() => router.push('/lookup')} hitSlop={10}>
            <Text style={{ fontSize: 20 }}>🔍</Text>
          </Pressable>
        ),
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Sheng' }} />
      <Stack.Screen name="practice/[id]" options={{ title: 'Speak' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="calibrate" options={{ title: 'Calibrate your voice' }} />
      <Stack.Screen name="lookup" options={{ title: 'Look it up', headerRight: () => null }} />
      <Stack.Screen name="diagnostics" options={{ title: 'Diagnostics' }} />
    </Stack>
  );
}
