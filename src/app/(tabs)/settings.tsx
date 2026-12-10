import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { loadInstallInfo, signingDaysLeft, SIGNING_DAYS, type InstallInfo } from '../../updates/install';
import { currentUpdateState } from '../../updates/updateInfo';
import { loadProfile } from '../../state/calibration';
import { installedVoices } from '../../speech/voice';
import { noVoiceCopy } from '../../feedback/copy';
import { useTheme } from '../../ui/theme';
import type { Language } from '../../types';

const LANGS: { lang: Language; name: string }[] = [{ lang: 'mandarin', name: 'Mandarin' }, { lang: 'cantonese', name: 'Cantonese' }];

/** Settings as status at a glance (UX review): your voice, the iPhone's voices, this copy of the app, help. */
export default function Settings() {
  const t = useTheme();
  const [install, setInstall] = useState<InstallInfo | null>(null);
  const [calibrated, setCalibrated] = useState<Record<string, boolean>>({});
  const [voices, setVoices] = useState<Record<string, { name: string } | null> | null>(null);
  const [howTo, setHowTo] = useState<Language | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadInstallInfo().then((i) => { if (alive) setInstall(i); }).catch(() => {});
    Promise.all(LANGS.map(({ lang }) => loadProfile(lang).then((p) => [lang, !!p] as const)))
      .then((r) => { if (alive) setCalibrated(Object.fromEntries(r)); }).catch(() => {});
    installedVoices().then((v) => { if (alive) setVoices(v); }).catch(() => { if (alive) setVoices(null); });
    return () => { alive = false; };
  }, []));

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
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} hitSlop={8}>
      <Text style={{ color: t.accent, fontSize: 16 }}>{label}</Text>
    </Pressable>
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

      {section('Voices on this iPhone', LANGS.map(({ lang, name }) => row(name, voices === null ? (
        <Text style={{ color: t.muted, fontSize: 16 }}>…</Text>
      ) : voices[lang] ? (
        <Text style={{ color: t.good, fontSize: 16 }}>✓ {voices[lang]!.name}</Text>
      ) : (
        <View style={{ gap: 4 }}>
          <Text style={{ color: t.bad, fontSize: 16 }}>✗ Missing: Sheng can’t speak {name}</Text>
          {howTo === lang
            ? <Text style={{ color: t.muted, lineHeight: 20 }}>{noVoiceCopy(lang)}</Text>
            : link('How to add it ›', () => setHowTo(lang), `How to add a ${name} voice`)}
        </View>
      ), lang)))}

      {section('This copy of Sheng', (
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
  note: { marginTop: -10, marginLeft: 4, lineHeight: 20 },
});
