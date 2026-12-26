import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Tap } from './Tap';
import { useTheme } from './theme';

const WEB = Platform.OS === 'web';
const MARGIN = 16;
/** On screens with a back button iOS leaves this much under the bar's buttons and title. */
const BELOW = 10;

type BackProps = { canGoBack?: boolean; label?: string; titleLayout?: { width: number }; screenLayout?: { width: number } };

/** iOS's back button: a white pill naming the last screen, or just the arrow when a long title needs the room. */
export function WebBack({ canGoBack, label = 'Back', titleLayout, screenLayout }: BackProps) {
  if (!canGoBack) return null;
  // Left over beside the title once the 🔍 circle, the arrow and the gaps have theirs; a letter is about 9 points.
  const room = (screenLayout?.width ?? 0) - (titleLayout?.width ?? 0) - 44 - 52 - MARGIN * 4;
  const named = label.length * 9 <= room;
  return (
    <Tap accessibilityRole="button" accessibilityLabel={`Back to ${label}`} onPress={() => router.back()} style={[styles.pill, styles.back]}>
      <Svg width={13} height={21} viewBox="0 0 13 21">
        <Path d="M11 2 2.5 10.5 11 19" stroke="#000" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      {named && <Text numberOfLines={1} style={styles.label}>{label}</Text>}
    </Tap>
  );
}

const styles = StyleSheet.create({
  pill: { height: 44, minWidth: 44, borderRadius: 22, backgroundColor: '#FCFCFC', alignItems: 'center', justifyContent: 'center' },
  back: { flexDirection: 'row', gap: 9, paddingHorizontal: 13 },
  label: { fontSize: 17, fontWeight: '500', color: '#000', paddingRight: 4 },
});

/**
 * The iPhone app's top bar, for the web version: a centred bold title, 44 points tall, with round white buttons. The web
 * default is a taller bar with the title on the left. Empty in the iPhone app, where iOS draws all of this itself.
 */
export const webHeader = {
  options: WEB ? {
    headerTitleAlign: 'center',
    headerTitleStyle: { fontSize: 17, fontWeight: '600' },
  } as const : {},
  back: WEB ? {
    headerLeft: (p: BackProps) => <WebBack {...p} />,
    // Never narrower than the button: a long one nudges the title along, as on iOS.
    headerLeftContainerStyle: { paddingLeft: MARGIN, paddingBottom: BELOW, minWidth: 'fit-content' as ViewStyle['minWidth'] },
    headerRightContainerStyle: { paddingRight: MARGIN, paddingBottom: BELOW },
    headerTitleContainerStyle: { paddingBottom: BELOW },
  } : {},
  bar: WEB ? { height: 44 } : undefined,
  backBar: WEB ? { height: 44 + BELOW } : undefined,
  button: WEB ? styles.pill : undefined,
};

/** Makes the page itself match the app: the strip behind the clock, and room for the home bar. */
export function WebPage({ children }: { children: ReactNode }) {
  const { bg } = useTheme();
  useEffect(() => {
    if (!WEB) return;
    // public/index.html follows the phone; this follows Settings → Appearance.
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
  }, [bg]);
  // Expo Router reports no safe area on the web, which put the tabs under the home bar.
  return WEB ? <SafeAreaProvider>{children}</SafeAreaProvider> : children;
}
