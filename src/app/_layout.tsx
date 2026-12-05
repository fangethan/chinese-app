import { Stack } from 'expo-router';
import { useTheme } from '../ui/theme';

export default function RootLayout() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerTintColor: t.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: t.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Sheng' }} />
      <Stack.Screen name="practice/[id]" options={{ title: 'Speak' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="calibrate" options={{ title: 'Calibrate your voice' }} />
    </Stack>
  );
}
