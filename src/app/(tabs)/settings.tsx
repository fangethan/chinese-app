import { useCallback, useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { loadInstallInfo, signingDaysLeft, SIGNING_DAYS, type InstallInfo } from '../../updates/install';
import { appCodeLabel, currentUpdateState } from '../../updates/updateInfo';
import { loadProfile } from '../../state/calibration';
import { offlineReadiness, translationTarget, type LangReadiness } from '../../offline/readiness';
import { downloadWordCheck } from '../../offline/wordCheck';
import { DOWNLOAD_MB } from '../../speech/wordCheckModel';
import { deleteTencent, downloadTencent, tencentReady } from '../../lookup/tencent';
import { MoveProgress } from '../../components/MoveProgress';
import { prepareTranslation } from '../../lookup/translate';
import { noVoiceCopy } from '../../feedback/copy';
import { useTheme } from '../../ui/theme';
import { SecondaryButton } from '../../ui/SecondaryButton';
import { Tap } from '../../ui/Tap';
import { setAppearance, useAppearance } from '../../state/appearance';
import type { Language } from '../../types';

const APPEARANCE_LABEL = { system: 'System', light: 'Light', dark: 'Dark' } as const;

const LANGS: { lang: Language; name: string }[] = [{ lang: 'mandarin', name: 'Mandarin' }, { lang: 'cantonese', name: 'Cantonese' }];

/** Settings as status at a glance (UX review): your voice, the iPhone's voices, this copy of the app, help. */
export default function Settings() {
  const t = useTheme();
  const web = Platform.OS === 'web';
  const appearance = useAppearance();
  const [install, setInstall] = useState<InstallInfo | null>(null);
  const [calibrated, setCalibrated] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState<Record<Language, LangReadiness> | null>(null);
  /** Which "how to fix" is open, e.g. "cantonese:voice". */
  const [howTo, setHowTo] = useState<string | null>(null);
  const [downloadFailed, setDownloadFailed] = useState<Language | null>(null);
  /** The web version's word check: percent done while it downloads. */
  const [wordCheck, setWordCheck] = useState<{ percent: number } | 'failed' | null>(null);
  const [tencent, setTencent] = useState<'none' | 'ready' | 'failed' | 'no-space' | { percent: number }>(() => (tencentReady() ? 'ready' : 'none'));
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadInstallInfo().then((i) => { if (alive) setInstall(i); }).catch(() => {});
    Promise.all(LANGS.map(({ lang }) => loadProfile(lang).then((p) => [lang, !!p] as const)))
      .then((r) => { if (alive) setCalibrated(Object.fromEntries(r)); }).catch(() => {});
    offlineReadiness().then((r) => { if (alive) setReady(r); }).catch(() => {});
    return () => { alive = false; };
  }, []));

  const downloadTranslation = async (lang: Language) => {
    setDownloadFailed(null);
    const ok = await prepareTranslation('en', await translationTarget(lang)).catch(() => false);
    if (!ok) setDownloadFailed(lang);
    setReady(await offlineReadiness().catch(() => ready));
  };

  const getWordCheck = async () => {
    setWordCheck({ percent: 0 });
    try {
      await downloadWordCheck((percent) => setWordCheck({ percent }));
      setWordCheck(null);
    } catch {
      setWordCheck('failed');
    }
    setReady(await offlineReadiness().catch(() => ready));
  };

  const getTencent = async () => {
    setTencent({ percent: 0 });
    try {
      await downloadTencent((percent) => setTencent({ percent }));
      setTencent('ready');
    } catch (e) {
      setTencent(e instanceof Error && e.message === 'no-space' ? 'no-space' : 'failed');
    }
  };

  const now = new Date();
  const left = install ? signingDaysLeft(install, now) : null;
  const until = install
    ? new Date(install.expiresAt ?? new Date(install.installedAt).getTime() + SIGNING_DAYS * 86400000)
    : null;
  const u = currentUpdateState();
  const codeLine = !u.isEnabled ? 'Built-in version (updates off)'
    : u.isEmbeddedLaunch || !u.createdAt ? '✓ Installed version, no updates yet'
    : `✓ Updated from your Mac · ${u.createdAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;

  const section = (title: string, children: ReactNode) => (
    <View style={{ gap: 6 }}>
      <Text style={[styles.h, { color: t.muted }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>{children}</View>
    </View>
  );
  const row = (left: string, right: ReactNode, key?: string) => (
    <View key={key ?? left} style={styles.row}>
      <Text style={{ color: t.text, fontSize: 16, width: 96 }}>{left}</Text>
      <View style={{ flex: 1 }}>{right}</View>
    </View>
  );
  const link = (label: string, onPress: () => void, a11y?: string) => (
    <Tap accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} hitSlop={8}>
      <Text style={{ color: t.accent, fontSize: 16 }}>{label}</Text>
    </Tap>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      {section('Your voice', LANGS.map(({ lang, name }) => row(name, (
        <View style={styles.split}>
          <Text style={{ color: calibrated[lang] ? t.good : t.muted, fontSize: 16 }}>{calibrated[lang] ? '✓ Calibrated' : 'Not calibrated yet'}</Text>
          {link(calibrated[lang] ? 'Redo' : 'Calibrate', () => router.push(`/calibrate?lang=${lang}`), calibrated[lang] ? `Calibrate ${name} again` : `Calibrate ${name}`)}
        </View>
      ), lang)))}
      <Text style={[styles.note, { color: t.muted }]}>Calibrating takes 20 seconds and makes tone checking fit your voice.</Text>

      {section('Appearance', (
        <View accessibilityRole="radiogroup" style={[styles.segment, { backgroundColor: t.bg, borderColor: t.line }]}>
          {(['system', 'light', 'dark'] as const).map((c) => {
            const on = appearance === c;
            return (
              <Tap
                key={c}
                accessibilityRole="radio"
                accessibilityLabel={`Appearance: ${APPEARANCE_LABEL[c]}`}
                accessibilityState={{ checked: on }}
                onPress={() => { void setAppearance(c); }}
                style={[styles.segmentItem, on && { backgroundColor: t.card, borderColor: t.line }]}
              >
                <Text style={{ color: on ? t.text : t.muted, fontWeight: on ? '700' : '500' }}>{APPEARANCE_LABEL[c]}</Text>
              </Tap>
            );
          })}
        </View>
      ))}

      {section('Ready for offline (e.g. on a plane)', LANGS.map(({ lang, name }) => {
        const r = ready?.[lang];
        const line = (ok: boolean | null, text: string, fixKey?: string, fixLabel?: string, fix?: ReactNode, action?: ReactNode) => (
          <View style={{ gap: 2 }}>
            <View style={styles.split}>
              <Text style={{ color: ok ? t.good : ok === false ? t.bad : t.muted, fontSize: 15, flex: 1 }}>{text}</Text>
              {action ?? (fixKey && howTo !== fixKey && link('How ›', () => setHowTo(fixKey), fixLabel))}
            </View>
            {fixKey && howTo === fixKey && <Text style={{ color: t.muted, lineHeight: 20 }}>{fix}</Text>}
          </View>
        );
        return (
          <View key={lang} style={{ gap: 6 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{name}</Text>
            {!r ? <Text style={{ color: t.muted }}>…</Text> : (
              <>
                {r.voice
                  ? line(true, `✓ Voice: ${r.voice}`)
                  : line(false, '✗ Voice', `${lang}:voice`, `How to add a ${name} voice`, noVoiceCopy(lang))}
                {r.sounds === null
                  ? line(null, '? Sound checking: reinstall HoneyTalk from your Mac to check')
                  : r.sounds
                    ? line(true, '✓ Sound checking')
                    : web
                      ? line(false, '✗ Sound checking (tones still checked)')
                    : line(false, '✗ Sound checking (tones still checked)', `${lang}:sounds`, `How to get ${name} sound checking offline`,
                      `Turn on Settings → General → Keyboard → Enable Dictation, and add the Chinese (${lang === 'mandarin' ? 'Simplified' : 'Cantonese'}) keyboard. On Wi-Fi, iPhone then downloads offline dictation. Some iPhones can’t do this for every language; your tones are always checked.`)}
                {r.translation || tencent === 'ready'
                  ? line(true, '✓ Sentence translation')
                  : r.translation === null
                    ? line(null, web ? '– Sentence translation is only in the iPhone app' : '– Sentence translation needs iOS 18 or newer')
                    : line(false, '✗ Sentence translation', undefined, undefined, undefined,
                      link('Download ›', () => { void downloadTranslation(lang); }, `Download ${name} translation`))}
                {downloadFailed === lang && <Text style={{ color: t.bad }}>Couldn’t download. Connect to Wi-Fi and try again.</Text>}
              </>
            )}
          </View>
        );
      }))}
      {web && ready && !ready.mandarin.sounds && (
        <View style={{ gap: 6 }}>
          {wordCheck && wordCheck !== 'failed'
            ? <Text style={{ color: t.text }}>Downloading: {wordCheck.percent}%. Keep HoneyTalk open.</Text>
            : <SecondaryButton label={`Download sound checking (${DOWNLOAD_MB} MB)`} onPress={() => { void getWordCheck(); }} />}
          {wordCheck === 'failed' && <Text style={{ color: t.bad }}>The download stopped. Try again on Wi-Fi: it carries on from where it got to.</Text>}
        </View>
      )}
      <Text style={[styles.note, { color: t.muted }]}>Lessons, review, your progress and the dictionary always work offline.</Text>

      {!web && section('Sentence translator', (
        <>
          <Text style={{ color: t.muted, lineHeight: 20 }}>Tencent’s translator, for whole sentences in Look it up, English to Chinese and back. It knows Cantonese the way people say it. Free, and works offline. Without it Look it up uses Apple’s, which is worse at Cantonese.</Text>
          {typeof tencent === 'object'
            ? <Text style={{ color: t.text }}>Downloading: {tencent.percent}%</Text>
            : tencent === 'ready'
              ? (
                <View style={styles.split}>
                  <Text style={{ color: t.good, fontSize: 15 }}>✓ Downloaded</Text>
                  {link('Delete', () => { deleteTencent(); setTencent('none'); }, 'Delete the sentence translator')}
                </View>
              )
              : <SecondaryButton label="Download (1.35 GB, use Wi-Fi)" onPress={() => { void getTencent(); }} />}
          {tencent === 'failed' && <Text style={{ color: t.bad }}>Couldn’t download. Connect to Wi-Fi and try again.</Text>}
          {tencent === 'no-space' && <Text style={{ color: t.bad }}>Not enough space on this iPhone: it needs about 2 GB free.</Text>}
        </>
      ))}

      {section('Move your progress', <MoveProgress />)}

      {section('This copy of HoneyTalk', web ? (
        <>
          <Text style={{ color: t.text, fontSize: 16 }}>✓ {appCodeLabel(u)}</Text>
          <Text style={{ color: t.muted, lineHeight: 20 }}>A new version arrives by itself, a few seconds after you open HoneyTalk with internet.</Text>
        </>
      ) : (
        <>
          <Text style={{ color: t.text, fontSize: 16 }}>{codeLine}</Text>
          {until && left !== null && (
            <Text style={{ color: left <= 2 ? t.bad : t.text, fontSize: 16 }}>
              Works until {until.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
              {left <= 2 ? ': reinstall from your Mac soon' : ''}
            </Text>
          )}
          <Text style={{ color: t.muted, lineHeight: 20 }}>Free Apple ID apps last 7 days; reinstall from your Mac to reset it. Progress is kept.</Text>
        </>
      ))}

      {section('Help', (
        <>
          {link('Report a problem ›', () => router.push('/diagnostics'))}
          <Text style={{ color: t.muted, lineHeight: 20 }}>See where speech checking misheard you, and share it to get it fixed.</Text>
        </>
      ))}

      <View style={{ alignItems: 'center', marginTop: 8 }}>{link('About & credits ›', () => router.push('/credits'))}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 18, paddingBottom: 48 },
  h: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginLeft: 4 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, padding: 3, gap: 3 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: 'transparent' },
  note: { marginTop: -10, marginLeft: 4, lineHeight: 20 },
});
