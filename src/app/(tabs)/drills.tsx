import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLanguage } from '../../state/language';
import { isUnitDone, useProgress } from '../../state/progress';
import { getScenarios, getUnit } from '../../content/course';
import { LanguageSwitch } from '../../ui/LanguageSwitch';
import { useWeakSpots } from '../../weakspots/useWeakSpots';
import { useReviewSummary } from '../../review/queue';
import { topWeakSpots } from '../../weakspots/store';
import { buildWeakSpotUnit } from '../../weakspots/drill';
import { describeWeakSpot } from '../../weakspots/confusions';
import { useTheme } from '../../ui/theme';

/** Practice tab: everything outside the lesson path, each with what it's for (UX review §1.1). */
export default function PracticeTab() {
  const t = useTheme();
  const [lang, setLang] = useLanguage();
  const progress = useProgress(lang);
  const weak = useWeakSpots(lang);
  const review = useReviewSummary(lang);
  const weakKeys = weak ? topWeakSpots(weak, 2) : [];
  const showWeak = !!progress && weakKeys.length > 0 && !!buildWeakSpotUnit(lang, weakKeys, progress, () => 0);

  const card = (key: string, title: string, sub: string, href: string, accent?: string, extra?: React.ReactNode) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.card, { backgroundColor: t.card, borderColor: accent ?? t.line, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[styles.title, { color: t.text }]}>{title}</Text>
      <Text style={{ color: t.muted, marginTop: 4, lineHeight: 20 }}>{sub}</Text>
      {extra}
    </Pressable>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <LanguageSwitch value={lang} onChange={setLang} />
      {review && review.deckSize > 0 && card('review',
        review.due > 0 ? `Daily review · ${review.due} due` : 'Daily review · all caught up ✓',
        review.due > 0 ? 'Words you’ve learned, back just before you’d forget them.' : 'Come back tomorrow.',
        `/review/${lang}`, review.due > 0 ? t.accent : undefined)}
      {showWeak && card('weak', 'Practise my weak spots', 'A short drill on the sounds that trip you up most:',
        `/weak/${lang}`, t.bad,
        weakKeys.map((k) => <Text key={k} style={{ color: t.muted, marginTop: 2 }}>• {describeWeakSpot(k, lang)}</Text>))}
      {card('shadow', 'Shadowing', 'Listen, then speak along with the native audio, line by line.', `/shadow/${lang}`)}
      {card('free', 'Free practice', 'Pick any word or phrase and say it as often as you like.', '/practice')}
      {progress && <Text style={[styles.label, { color: t.muted }]}>Scenarios</Text>}
      {progress && getScenarios(lang).map((s) => {
        const missing = (s.requires ?? []).filter((id) => !isUnitDone(progress, id));
        const title = `${ICON[s.index] ?? ''} ${s.title}`.trim();
        if (missing.length === 0) return card(s.id, title, s.goal, `/unit/${s.id}/play?part=conversation`);
        return (
          <View key={s.id} style={[styles.card, { backgroundColor: t.card, borderColor: t.line, opacity: 0.6 }]}>
            <Text style={[styles.title, { color: t.text }]}>🔒 {s.title}</Text>
            <Text style={{ color: t.muted, marginTop: 4, lineHeight: 20 }}>Opens after: {missing.map((id) => getUnit(id)?.title).join(', ')}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

/** Scenario icons, in content order: Restaurant, Taxi, Family dinner. */
const ICON = ['🍜', '🚕', '👨‍👩‍👧'];

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 48 },
  card: { borderWidth: 1.5, borderRadius: 16, padding: 16 },
  title: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 8 },
});
