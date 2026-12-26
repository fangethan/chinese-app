import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useTheme } from '../../ui/theme';
import { webHeader } from '../../ui/webLook';

function icon(glyph: string, fontFamily?: string) {
  const TabIcon = ({ color }: { color: ColorValue }) => <Text style={{ fontSize: 20, color, fontFamily }}>{glyph}</Text>;
  return TabIcon;
}

/** Four tabs: the lesson path, practice outside it, the lookup tool, settings (UX review §1.1). */
export default function TabsLayout() {
  const t = useTheme();
  const web = webHeader(t);
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.bg, ...web.bar },
        ...web.options,
        headerTintColor: t.text,
        headerShadowVisible: false,
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { flexShrink: 0 }, // on the web the taller icon would squeeze it
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.line },
        sceneStyle: { backgroundColor: t.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Learn', headerTitle: 'HoneyTalk', tabBarIcon: icon('学') }} />
      <Tabs.Screen name="drills" options={{ title: 'Practice', tabBarIcon: icon('◎') }} />
      <Tabs.Screen name="lookup" options={{ title: 'Look it up', tabBarIcon: icon('⌕') }} />
      {/* Menlo is where iOS finds this gear; Safari would pick another font's. */}
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('⚙︎', 'Menlo') }} />
    </Tabs>
  );
}
