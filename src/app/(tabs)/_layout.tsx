import { Text, type ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useTheme } from '../../ui/theme';

function icon(glyph: string) {
  const TabIcon = ({ color }: { color: ColorValue }) => <Text style={{ fontSize: 20, color }}>{glyph}</Text>;
  return TabIcon;
}

/** Four tabs: the lesson path, practice outside it, the lookup tool, settings (UX review §1.1). */
export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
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
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('⚙︎') }} />
    </Tabs>
  );
}
