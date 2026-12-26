import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTheme } from '../ui/theme';
import { webHeader, WebPage } from '../ui/webLook';
import { CrashScreen } from '../diagnostics/CrashScreen';
import { startDiagnostics } from '../diagnostics/startup';
import { appearanceLoaded } from '../state/appearance';
import { Tap } from '../ui/Tap';

// Start reading the saved Light/Dark choice as soon as the app loads.
const appearanceReady = appearanceLoaded();

/** Home is always behind a page, so Back works on one opened by itself: iOS reloads the web app where it was when memory ran out. */
export const unstable_settings = { anchor: '(tabs)' };

/** A crash anywhere below shows a calm screen and is recorded (Settings → Diagnostics). */
export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  const t = useTheme();
  const web = webHeader(t);
  // Draw nothing until the saved look is applied, so Light/Dark never flashes the other scheme at launch.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    startDiagnostics();
    let alive = true;
    void appearanceReady.then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  if (!ready) return null;
  return (
    <WebPage>
      <Stack
        screenOptions={{
          title: '', // until a page has loaded its own: the default is its file name, unit/[id]/index
          headerStyle: { backgroundColor: t.bg, ...web.backBar },
          ...web.options,
          ...web.back,
          headerTintColor: t.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg },
          // Look it up from inside a lesson too (design §7h); the tab bar covers the rest.
          headerRight: () => (
            <Tap accessibilityRole="button" accessibilityLabel="Look it up" onPress={() => router.push('/look-it-up')} hitSlop={10} style={web.button}>
              <Text style={{ fontSize: 20 }}>🔍</Text>
            </Tap>
          ),
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'HoneyTalk' }} />
        <Stack.Screen name="look-it-up" options={{ title: 'Look it up', headerRight: undefined }} />
        <Stack.Screen name="practice/[id]" options={{ title: 'Speak' }} />
        <Stack.Screen name="calibrate" options={{ title: 'Calibrate your voice' }} />
        <Stack.Screen name="diagnostics" options={{ title: 'Report a problem' }} />
        <Stack.Screen name="credits" options={{ title: 'About & credits' }} />
      </Stack>
    </WebPage>
  );
}
