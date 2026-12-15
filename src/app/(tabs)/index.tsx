import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, router, useFocusEffect } from 'expo-router';
import { getStages, type CourseStage } from '../../content/course';
import { useIsCalibrated } from '../../state/useIsCalibrated';
import { useLanguage } from '../../state/language';
import {
  isStageTestUnlocked, isStageUnlocked, isUnitDone, isUnitUnlocked, useProgress, type Progress,
} from '../../state/progress';
import { LanguageSwitch } from '../../ui/LanguageSwitch';
import { useReviewSummary } from '../../review/queue';
import { useTheme } from '../../ui/theme';
import { savedSessionIds } from '../../lessons/savedSession';
import { loadInstallInfo, signingDaysLeft, type InstallInfo } from '../../updates/install';
import { upNext, wordsLearned, type UpNext } from '../../lessons/upNext';
import type { Language } from '../../types';
import { Tap } from '../../ui/Tap';
import { prepareTranslations, translationInstalled } from '../../lookup/translate';
import { translationTarget } from '../../offline/readiness';

/** The stages after the ones built so far (design §5), shown as what's coming. */
const COMING: Record<number, string> = { 1: 'Survival', 2: 'Everyday', 3: 'Conversational', 4: 'Independent', 5: 'Fluent', 6: 'Advanced' };

export default function Home() {
  const t = useTheme();
  const [lang, setLang] = useLanguage();
  const calibrated = useIsCalibrated(lang);
  const progress = useProgress(lang);
  const review = useReviewSummary(lang);
  const [inProgress, setInProgress] = useState<string[]>([]);
  const [install, setInstall] = useState<InstallInfo | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    savedSessionIds().then((ids) => { if (alive) setInProgress(ids); }).catch(() => {});
    loadInstallInfo().then((i) => { if (alive) setInstall(i); }).catch(() => {});
    return () => { alive = false; };
  }, []));
  const stages = getStages(lang);
  const nextStage = stages.length;
  const next = progress ? upNext(lang, progress, inProgress) : null;
  const current = next && next.kind !== 'done' ? next.stage.stage : null;
  const learned = progress ? wordsLearned(lang, progress) : 0;
  const left = install ? signingDaysLeft(install, new Date()) : null;

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <LanguageSwitch value={lang} onChange={setLang} />
      {left !== null && left <= 2 && (
        <View style={[styles.tip, { borderColor: t.bad, borderStyle: 'solid' }]}>
          <Text style={{ color: t.bad, fontWeight: '700' }}>
            {left === 0 ? 'Reinstall now' : `Reinstall within ${left} day${left === 1 ? '' : 's'}`}
          </Text>
          <Text style={{ color: t.muted, marginTop: 2 }}>
            Free Apple ID signing lasts 7 days; after that the app won’t open until it’s reinstalled from the Mac. Your progress is kept.
          </Text>
        </View>
      )}
      {next && <UpNextCard next={next} lang={lang} />}
      <TranslatorOffer />

      <View style={styles.today}>
        {learned > 0 && <Text style={{ color: t.muted, flex: 1 }}>{learned} words learned</Text>}
        {review && review.deckSize > 0 && (
          <Tap
            accessibilityRole="button"
            onPress={() => router.push(`/review/${lang}`)}
            style={[styles.chip, { borderColor: review.due > 0 ? t.accent : t.line, backgroundColor: t.card }]}
          >
            <Text style={{ color: review.due > 0 ? t.accent : t.muted, fontWeight: '600' }}>
              {review.due > 0 ? `Review · ${review.due} due` : 'Review · done ✓'}
            </Text>
          </Tap>
        )}
      </View>

      {calibrated === false && (
        <Link href={`/calibrate?lang=${lang}`} asChild>
          <Pressable style={StyleSheet.flatten([styles.tip, { borderColor: t.line }])}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Calibrate your voice</Text>
            <Text style={{ color: t.muted, marginTop: 2 }}>
              {lang === 'cantonese'
                ? 'Needed to tell Cantonese level tones (1, 3, 6) apart. Takes 20 seconds.'
                : 'Makes tone checking more accurate. Takes 20 seconds.'}
            </Text>
          </Pressable>
        </Link>
      )}
      {__DEV__ && (
        <Link href="/dev/strictness" style={{ color: t.muted, alignSelf: 'flex-end' }}>Strictness check (dev)</Link>
      )}

      {progress && stages.map((s) => (
        <StageSection key={`${lang}-${s.stage}`} stage={s} progress={progress} lang={lang} startOpen={s.stage === current} />
      ))}
      {COMING[nextStage] && (
        <Text style={[styles.coming, { color: t.muted }]}>Stage {nextStage} · {COMING[nextStage]}: coming next</Text>
      )}
    </ScrollView>
  );
}

const LANGS: Language[] = ['mandarin', 'cantonese'];
const OFFER_DISMISSED = 'translatorOffer.dismissed';

/**
 * Offered from the first open: Apple's free on-device translator, so Look it up translates whole sentences
 * (without it, only word meanings). iOS needs the person to approve the download, so it can't happen silently.
 */
function TranslatorOffer() {
  const t = useTheme();
  const [show, setShow] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false); // iOS's prompt is open: a second tap starts nothing
  useEffect(() => {
    let alive = true;
    (async () => {
      if (await AsyncStorage.getItem(OFFER_DISMISSED)) return;
      const installed = await Promise.all(LANGS.map(async (l) => translationInstalled('en', await translationTarget(l))));
      if (alive) setShow(installed.includes(false)); // null: this iPhone can't translate, so nothing to offer
    })().catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!show) return null;

  const download = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    let ok = false;
    try {
      ok = await prepareTranslations(await Promise.all(LANGS.map(async (l) => ['en', await translationTarget(l)] as [string, string])));
    } catch { /* counts as failed */ } finally {
      busy.current = false;
    }
    if (ok) setShow(false);
    else setFailed(true);
  };
  const notNow = () => { setShow(false); void AsyncStorage.setItem(OFFER_DISMISSED, '1'); };

  return (
    <View style={[styles.tip, { borderColor: t.accent, borderStyle: 'solid', gap: 8 }]}>
      <Text style={{ color: t.text, fontWeight: '700' }}>Translate whole sentences</Text>
      <Text style={{ color: t.muted, lineHeight: 20 }}>
        Download Apple’s free Mandarin and Cantonese translator once, on Wi-Fi, and Look it up turns anything you type into a
        real sentence, offline. Without it you get word meanings only.
      </Text>
      <View style={{ flexDirection: 'row', gap: 20 }}>
        <Tap accessibilityRole="button" accessibilityLabel="Download the free translator" onPress={() => { void download(); }}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>⬇ Download (free)</Text>
        </Tap>
        <Tap accessibilityRole="button" onPress={notNow}>
          <Text style={{ color: t.muted }}>Not now</Text>
        </Tap>
      </View>
      {failed && <Text style={{ color: t.bad, lineHeight: 20 }}>Couldn’t download. Connect to Wi-Fi (and turn off Airplane Mode), then try again.</Text>}
    </View>
  );
}

/** The one big thing to do next (UX review §1.2). */
function UpNextCard({ next, lang }: { next: UpNext; lang: Language }) {
  const t = useTheme();
  if (next.kind === 'done') {
    return (
      <View style={[styles.hero, { backgroundColor: t.card, borderColor: t.line }]}>
        <Text style={[styles.heroTitle, { color: t.text }]}>All caught up 🎉</Text>
        <Text style={{ color: t.muted, marginTop: 4 }}>New stages are on the way. Keep your words fresh with Review and Practice.</Text>
      </View>
    );
  }
  const { title, sub, verb, href } =
    next.kind === 'continue' ? { title: next.unit.title, sub: next.unit.goal, verb: 'Continue', href: `/unit/${next.unit.id}` }
    : next.kind === 'lesson' ? { title: next.unit.title, sub: next.unit.goal, verb: 'Start', href: `/unit/${next.unit.id}` }
    : next.kind === 'story' ? { title: `Story: ${next.story.title}`, sub: next.story.english, verb: 'Read', href: `/story/${next.story.id}` }
    : { title: `Stage ${next.stage.stage} test`, sub: 'Score 80% to open the next stage.', verb: 'Take the test', href: `/test/${lang}/${next.stage.stage}` };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Up next: ${title}. ${verb}`}
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.hero, { backgroundColor: t.card, borderColor: t.accent, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={{ color: t.accent, fontWeight: '700', letterSpacing: 0.5 }}>
        {next.kind === 'continue' ? 'PICK UP WHERE YOU LEFT OFF' : 'UP NEXT'} · STAGE {next.stage.stage}
      </Text>
      <Text style={[styles.heroTitle, { color: t.text }]}>{title}</Text>
      <Text style={{ color: t.muted, lineHeight: 20 }}>{sub}</Text>
      <View style={[styles.heroButton, { backgroundColor: t.accent }]}>
        <Text style={{ color: t.onAccent, fontWeight: '700', fontSize: 16 }}>{verb}</Text>
      </View>
    </Pressable>
  );
}

function StageSection({ stage, progress, lang, startOpen }: { stage: CourseStage; progress: Progress; lang: Language; startOpen: boolean }) {
  const t = useTheme();
  const open = isStageUnlocked(progress, stage.stage);
  const testOpen = isStageTestUnlocked(progress, stage);
  const test = progress.tests[stage.stage];
  const nothingDone = stage.units.every((u) => !isUnitDone(progress, u.id));
  const doneCount = stage.units.filter((u) => isUnitDone(progress, u.id)).length;
  // Folded unless it's the current stage, until the learner taps the header.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const expanded = toggled ?? startOpen;
  const status = test?.passed ? 'passed ✓' : open ? `${doneCount} of ${stage.units.length} lessons` : 'locked 🔒';
  const header = (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={`Stage ${stage.stage} · ${stage.title}, ${expanded ? 'hide' : 'show'} lessons`}
      onPress={() => setToggled(!expanded)}
      style={styles.stageHeader}
    >
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[styles.stage, { color: open ? t.text : t.muted }]}>Stage {stage.stage} · {stage.title}</Text>
          <Text style={{ color: t.muted, flex: 1, textAlign: 'right' }}>{status}</Text>
        </View>
        {open && !test?.passed && (
          <View style={[styles.bar, { backgroundColor: t.line }]}>
            <View style={[styles.barFill, { backgroundColor: t.accent, width: `${Math.round((doneCount / Math.max(1, stage.units.length)) * 100)}%` }]} />
          </View>
        )}
      </View>
      <Text style={{ color: t.muted, fontSize: 16 }}>{expanded ? '▾' : '▸'}</Text>
    </Tap>
  );
  if (!expanded) return header;
  return (
    <View style={{ gap: 8 }}>
      {header}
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
              <Tap accessibilityRole="button" accessibilityLabel={`Test out of ${u.title}`} onPress={() => router.push(`/testout/${u.id}`)} style={styles.testOut}>
                <Text style={{ color: t.accent }}>Know these? Test out</Text>
              </Tap>
            )}
          </View>
        );
      })}
      {stage.stories.map((st) => {
        const best = progress.stories[st.id];
        const state = best ? 'done' : testOpen ? 'open' : 'locked';
        return (
          <Tap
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
          </Tap>
        );
      })}
      <Tap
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
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 48 },
  hero: { borderWidth: 2, borderRadius: 20, padding: 18, gap: 6 },
  heroTitle: { fontSize: 24, fontWeight: '800' },
  heroButton: { alignSelf: 'flex-start', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 22, marginTop: 8 },
  today: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'flex-end' },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 },
  tip: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 12 },
  stageHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingVertical: 4 },
  stage: { fontSize: 20, fontWeight: '700' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, borderWidth: 1 },
  icon: { fontSize: 20, width: 28, textAlign: 'center' },
  coming: { textAlign: 'center', marginTop: 12 },
  testOut: { alignSelf: 'flex-end', paddingHorizontal: 8, paddingVertical: 2 },
});
