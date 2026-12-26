import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useRecorder, MicDenied } from '../audio/useRecorder';
import { MicHelp } from '../components/MicHelp';
import { readRecording } from '../audio/readRecording';
import { decodeWav } from '../audio/wav';
import { trackPitch } from '../pitch/yin';
import { medianHz, profileFromCalibration } from '../pitch/normalize';
import { MIC_DID_NOT_START } from '../feedback/copy';
import { saveProfile } from '../state/calibration';
import { useTheme } from '../ui/theme';
import type { Language } from '../types';
import { Tap } from '../ui/Tap';

const PROMPTS: Record<Language, { high: [string, string]; low: [string, string] }> = {
  mandarin: { high: ['衣', 'yī'], low: ['衣', 'yī'] },
  cantonese: { high: ['詩', 'si1'], low: ['時', 'si4'] },
};
/** High must be at least ~5 semitones above low to be a usable range. */
const MIN_RATIO = 1.33;

export default function Calibrate() {
  const t = useTheme();
  const { lang: raw } = useLocalSearchParams<{ lang: string }>();
  const lang: Language = raw === 'cantonese' ? 'cantonese' : 'mandarin';
  const rec = useRecorder();
  const [step, setStep] = useState<'high' | 'low'>('high');
  const [highHz, setHighHz] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [char, roman] = PROMPTS[lang][step];
  const instruction = step === 'high'
    ? 'at the top of your normal speaking voice — high, but not straining.'
    : 'at the bottom of your normal speaking voice — low, but not croaky.';

  const onPress = async () => {
    if (!rec.recording) {
      setMessage(null);
      setBusy(true); // the microphone can take a moment to start
      try { await rec.start(); } catch (e) { if (!(e instanceof MicDenied)) setMessage(MIC_DID_NOT_START); }
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const { samples, sampleRate } = decodeWav(await readRecording(await rec.stop()));
      const hz = medianHz(trackPitch(samples, sampleRate));
      if (!hz) { setMessage("I didn't hear you — try again."); return; }
      if (step === 'high') { setHighHz(hz); setStep('low'); return; }
      if (!highHz || highHz / hz < MIN_RATIO) {
        setMessage('Those two were too close together. Start again with a bigger gap between high and low.');
        setHighHz(null);
        setStep('high');
        return;
      }
      await saveProfile(lang, profileFromCalibration(highHz, hz));
      router.back();
    } catch {
      setMessage('Something went wrong — try again.');
    } finally {
      setBusy(false);
    }
  };

  if (rec.permission === 'denied') {
    return (
      <View style={[styles.page, { backgroundColor: t.bg }]}>
        <MicHelp />
      </View>
    );
  }

  return (
    <View style={[styles.page, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.muted }}>{lang === 'cantonese' ? 'Cantonese' : 'Mandarin'} · step {step === 'high' ? 1 : 2} of 2</Text>
      <Text style={[styles.hanzi, { color: t.text }]}>{char}</Text>
      <Text style={{ color: t.text, fontSize: 20 }}>{roman}</Text>
      <Text style={[styles.instr, { color: t.text }]}>Hold it for a second, {instruction}</Text>
      <Tap
        accessibilityRole="button"
        onPress={onPress}
        disabled={busy}
        style={[styles.mic, { backgroundColor: rec.recording ? t.bad : t.accent }]}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={[styles.micText, { color: rec.recording ? '#fff' : t.onAccent }]}>{rec.recording ? '■ Stop' : '● Record'}</Text>}
      </Tap>
      {message && <Text style={{ color: t.bad, textAlign: 'center' }}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 24, gap: 16, alignItems: 'center', justifyContent: 'center' },
  hanzi: { fontSize: 72 },
  instr: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
  mic: { borderRadius: 999, paddingVertical: 18, paddingHorizontal: 40, minWidth: 180, alignItems: 'center' },
  micText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
