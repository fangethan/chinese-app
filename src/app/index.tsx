import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import { getStages, type CourseStage } from '../content/course';
import { useIsCalibrated } from '../state/useIsCalibrated';
import { useLanguage } from '../state/language';
import {
  isStageTestUnlocked, isStageUnlocked, isUnitDone, isUnitUnlocked, useProgress, type Progress,
} from '../state/progress';
import { LanguageSwitch } from '../ui/LanguageSwitch';
import { useWeakSpots } from '../weakspots/useWeakSpots';
import { useReviewSummary } from '../review/queue';
import { topWeakSpots } from '../weakspots/store';
import { buildWeakSpotUnit } from '../weakspots/drill';
import { describeWeakSpot } from '../weakspots/confusions';
import { useTheme } from '../ui/theme';
import type { Language } from '../types';

/** The stages after the ones built so far (design §5), shown as what's coming. */
const COMING: Record<number, string> = { 1: 'Survival', 2: 'Everyday', 3: 'Conversational', 4: 'Independent', 5: 'Fluent', 6: 'Advanced' };

export default function Home() {
  const t = useTheme();
  const [lang, setLang] = useLanguage();
  const calibrated = useIsCalibrated(lang);
  const progress = useProgress(lang);
  const weak = useWeakSpots(lang);
  const review = useReviewSummary(lang);
  const stages = getStages(lang);
  const weakKeys = weak ? topWeakSpots(weak, 2) : [];
  const showWeak = !!progress && weakKeys.length > 0 && !!buildWeakSpotUnit(lang, weakKeys, progress, () => 0);
  const nextStage = stages.length;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <LanguageSwitch value={lang} onChange={setLang} />
      {!calibrated && (
        <Link href={`/calibrate?lang=${lang}`} asChild>
          <Pressable style={StyleSheet.flatten([styles.banner, { backgroundColor: t.card, borderColor: t.accent }])}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Calibrate your voice</Text>
            <Text style={{ color: t.muted, marginTop: 2 }}>
              {lang === 'cantonese'
                ? 'Needed to tell Cantonese level tones (1, 3, 6) apart. Takes 20 seconds.'
                : 'Makes tone checking more accurate. Takes 20 seconds.'}
            </Text>
          </Pressable>
        </Link>
      )}
      <Pressable accessibilityRole="button" onPress={() => router.push('/lookup')} style={StyleSheet.flatten([styles.banner, { backgroundColor: t.card, borderColor: t.line }])}>
        <Text style={{ color: t.text, fontWeight: '600' }}>🔍 Look it up</Text>
        <Text style={{ color: t.muted, marginTop: 2 }}>Type English or Chinese, or take a photo of a menu.</Text>
      </Pressable>
      <View style={styles.links}>
        <Link href="/practice" style={{ color: t.accent, fontSize: 16 }}>Free practice</Link>
        <Link href={`/shadow/${lang}`} style={{ color: t.accent, fontSize: 16 }}>Shadowing</Link>
        <Link href="/settings" style={{ color: t.accent, fontSize: 16 }}>Settings</Link>
      </View>
      {__DEV__ && (
        <Link href="/dev/strictness" style={{ color: t.muted, alignSelf: 'flex-end' }}>Strictness check (dev)</Link>
      )}

      {review && review.deckSize > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/review/${lang}`)}
          style={StyleSheet.flatten([styles.banner, { backgroundColor: t.card, borderColor: review.due > 0 ? t.accent : t.line }])}
        >
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>
            {review.due > 0 ? `Daily review · ${review.due} due` : 'Daily review · all caught up ✓'}
          </Text>
          <Text style={{ color: t.muted, marginTop: 2 }}>
            {review.due > 0 ? 'Words you’ve learned, back just before you’d forget them.' : 'Come back tomorrow.'}
          </Text>
        </Pressable>
      )}

      {showWeak && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/weak/${lang}`)}
          style={StyleSheet.flatten([styles.banner, { backgroundColor: t.card, borderColor: t.bad }])}
        >
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 16 }}>Practise my weak spots</Text>
          {weakKeys.map((k) => (
            <Text key={k} style={{ color: t.muted, marginTop: 2 }}>• {describeWeakSpot(k, lang)}</Text>
          ))}
        </Pressable>
      )}

      {progress && stages.map((s) => (
        <StageSection key={s.stage} stage={s} progress={progress} lang={lang} />
      ))}
      {COMING[nextStage] && (
        <Text style={[styles.coming, { color: t.muted }]}>Stage {nextStage} · {COMING[nextStage]}: coming next</Text>
      )}
    </ScrollView>
  );
}

function StageSection({ stage, progress, lang }: { stage: CourseStage; progress: Progress; lang: Language }) {
  const t = useTheme();
  const open = isStageUnlocked(progress, stage.stage);
  const testOpen = isStageTestUnlocked(progress, stage);
  const test = progress.tests[stage.stage];
  const nothingDone = stage.units.every((u) => !isUnitDone(progress, u.id));
  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.stage, { color: open ? t.text : t.muted }]}>Stage {stage.stage} · {stage.title}</Text>
      {lang === 'cantonese' && stage.stage === 0 && nothingDone && (
        <Link href="/placement" style={{ color: t.accent, fontSize: 16 }}>
          Already know some Cantonese? Take the placement check
        </Link>
      )}
      {stage.units.map((u) => {
        const done = isUnitDone(progress, u.id);
        const unlocked = isUnitUnlocked(progress, stage, u);
        const state = done ? 'done' : unlocked ? 'open' : 'locked';
        // Cantonese learners may know Stage 1+ words already: they can skip a unit by saying them all (§7a).
        const canTestOut = lang === 'cantonese' && stage.stage >= 1 && open && !done;
        return (
          <View key={u.id} style={{ gap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${u.title}, ${state}`}
              disabled={!unlocked && !done}
              onPress={() => router.push(`/unit/${u.id}`)}
              style={({ pressed }) => [styles.row, { backgroundColor: t.card, borderColor: state === 'open' ? t.accent : t.line, opacity: state === 'locked' ? 0.5 : pressed ? 0.7 : 1 }]}
            >
              <Text style={[styles.icon, { color: done ? t.good : t.text }]}>{done ? '✓' : unlocked ? '▶' : '🔒'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{u.index + 1}. {u.title}</Text>
                <Text style={{ color: t.muted, marginTop: 2 }}>{u.goal}</Text>
              </View>
            </Pressable>
            {canTestOut && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Test out of ${u.title}`} onPress={() => router.push(`/testout/${u.id}`)} style={styles.testOut}>
                <Text style={{ color: t.accent }}>Know these? Test out</Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {stage.stories.map((st) => {
        const best = progress.stories[st.id];
        const state = best ? 'done' : testOpen ? 'open' : 'locked';
        return (
          <Pressable
            key={st.id}
            accessibilityRole="button"
            accessibilityLabel={`Story: ${st.title}, ${state}`}
            disabled={state === 'locked'}
            onPress={() => router.push(`/story/${st.id}`)}
            style={[styles.row, { backgroundColor: t.card, borderColor: state === 'open' ? t.accent : t.line, opacity: state === 'locked' ? 0.5 : 1 }]}
          >
            <Text style={[styles.icon, { color: best ? t.good : t.text }]}>{best ? '✓' : state === 'open' ? '📖' : '🔒'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>Story: {st.title}</Text>
              <Text style={{ color: t.muted, marginTop: 2 }}>
                {best ? `Best score ${best.score}%` : state === 'open' ? st.english : 'Opens when the lessons above are done'}
              </Text>
            </View>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Stage test, ${test?.passed ? 'passed' : testOpen ? 'open' : 'locked'}`}
        disabled={!testOpen}
        onPress={() => router.push(`/test/${lang}/${stage.stage}`)}
        style={[styles.row, { backgroundColor: t.card, borderColor: testOpen && !test?.passed ? t.accent : t.line, opacity: testOpen ? 1 : 0.5 }]}
      >
        <Text style={[styles.icon, { color: test?.passed ? t.good : t.text }]}>{test?.passed ? '✓' : testOpen ? '★' : '🔒'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>Stage test</Text>
          <Text style={{ color: t.muted, marginTop: 2 }}>
            {test ? `Best score ${test.score}%${test.passed ? '' : ' · 80% opens the next stage'}` : 'Score 80% to open the next stage'}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 48 },
  banner: { borderWidth: 1.5, borderRadius: 14, padding: 14 },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  stage: { fontSize: 20, fontWeight: '700', marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1 },
  icon: { fontSize: 20, width: 28, textAlign: 'center' },
  coming: { textAlign: 'center', marginTop: 12 },
  testOut: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingVertical: 2 },
});
