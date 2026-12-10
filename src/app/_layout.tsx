import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTheme } from '../ui/theme';
import { CrashScreen } from '../diagnostics/CrashScreen';
import { startDiagnostics } from '../diagnostics/startup';
import { loadAppearance } from '../state/appearance';

/** A crash anywhere below shows a calm screen and is recorded (Settings → Diagnostics). */
export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  const t = useTheme();
  useEffect(() => { startDiagnostics(); void loadAppearance(); }, []);
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.bg },
        // Look it up from inside a lesson too (design §7h); the tab bar covers the rest.
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Look it up" onPress={() => router.navigate('/lookup')} hitSlop={10}>
            <Text style={{ fontSize: 20 }}>🔍</Text>
          </Pressable>
        ),
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'HoneyTalk' }} />
      <Stack.Screen name="practice/[id]" options={{ title: 'Speak' }} />
      <Stack.Screen name="calibrate" options={{ title: 'Calibrate your voice' }} />
      <Stack.Screen name="diagnostics" options={{ title: 'Report a problem' }} />
      <Stack.Screen name="credits" options={{ title: 'About & credits' }} />
    </Stack>
  );
}
