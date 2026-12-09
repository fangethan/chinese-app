import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { daysLeft, loadInstallInfo, signingDaysLeft, SIGNING_DAYS, type InstallInfo } from '../../updates/install';
import { useTheme } from '../../ui/theme';
import { appCodeLabel, currentUpdateState } from '../../updates/updateInfo';

export default function Settings() {
  const t = useTheme();
  const [install, setInstall] = useState<InstallInfo | null>(null);
  useFocusEffect(useCallback(() => {
    let alive = true;
    loadInstallInfo().then((i) => { if (alive) setInstall(i); }).catch(() => {});
    return () => { alive = false; };
  }, []));
  const now = new Date();
  const used = install ? SIGNING_DAYS - daysLeft(install, now) : 0;
  const left = install ? signingDaysLeft(install, now) : 0;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Text style={[styles.h, { color: t.text }]}>Speech</Text>
      <Text style={{ color: t.text, lineHeight: 22 }}>
        Sheng uses your iPhone’s built-in speech. It’s free, with no account.
      </Text>
      <Text style={{ color: t.muted, lineHeight: 22 }}>
        • Sounds are checked with Apple speech recognition. It needs internet unless Chinese dictation is downloaded
        on this iPhone. Without it, only your tones are checked, and Sheng tells you so.
      </Text>
      <Text style={{ color: t.muted, lineHeight: 22 }}>
        • For a more natural native voice, download one in Settings → Accessibility → Spoken Content → Voices →
        Chinese (pick an Enhanced or Premium voice for China mainland and Hong Kong).
      </Text>

      <View style={{ height: 16 }} />
      <Text style={[styles.h, { color: t.text }]}>About the dictionaries</Text>
      <Text style={{ color: t.muted, lineHeight: 22 }}>
        Look it up uses CC-CEDICT by MDBG (mdbg.net/chinese/dictionary?page=cc-cedict), modified (pointer-only
        entries removed, compacted), shared under CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0), and
        to-jyutping (BSD-2-Clause) for Cantonese readings. Translation and photo reading use Apple’s on-device
        Translation and Vision.
      </Text>

      <View style={{ height: 16 }} />
      <Text style={[styles.h, { color: t.text }]}>Your voice</Text>
      <Link href="/calibrate?lang=mandarin" style={{ color: t.accent, fontSize: 16 }}>Calibrate for Mandarin</Link>
      <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 16 }}>Calibrate for Cantonese</Link>

      <View style={{ height: 16 }} />
      <Text style={[styles.h, { color: t.text }]}>Help</Text>
      <Link href="/diagnostics" style={{ color: t.accent, fontSize: 16 }}>Diagnostics</Link>

      <View style={{ height: 16 }} />
      <Text style={[styles.h, { color: t.text }]}>App version</Text>
      <Text style={{ color: t.muted, lineHeight: 22 }}>{appCodeLabel(currentUpdateState())}</Text>
      {install && (
        <Text style={{ color: left <= 2 ? t.bad : t.muted, lineHeight: 22 }}>
          Installed {used === 0 ? 'today' : `${used} day${used === 1 ? '' : 's'} ago`} · reinstall within {left} day{left === 1 ? '' : 's'} (free Apple ID signing lasts {SIGNING_DAYS})
        </Text>
      )}
      <Text style={{ color: t.muted, lineHeight: 22 }}>
        New versions come from your Mac over Tailscale when you open Sheng, and are used the next time it opens.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  h: { fontSize: 20, fontWeight: '700' },
});
