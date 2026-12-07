import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { File } from 'expo-file-system';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { getPracticeItem } from '../../content/practice';
import { useRecorder, MicDenied } from '../../audio/useRecorder';
import { playUri } from '../../audio/play';
import { assessPronunciation } from '../../azure/pronunciation';
import { synthesize, TtsUnavailable } from '../../azure/tts';
import { analyzeAttempt } from '../../feedback/analyze';
import { buildCorrection, modelSsml } from '../../feedback/correction';
import { loadProfile } from '../../state/calibration';
import { useIsCalibrated } from '../../state/useIsCalibrated';
import { romanizeWithTone } from '../../tones/describe';
import { SyllableRow } from '../../components/SyllableRow';
import { PitchChart } from '../../components/PitchChart';
import { useTheme } from '../../ui/theme';
import type { Evaluation, SoundOutcome, SpeakerProfile } from '../../types';
import { FALSE_PASS_SUFFIX, heardAsCopy, RETRY_COPY, SOUND_UNAVAILABLE_COPY, TONES_ONLY_LABEL } from '../../feedback/copy';
import { takeUncheckedWarning } from '../../feedback/uncheckedWarning';
import { saveStrictnessSample } from '../../dev/strictnessCapture';

type Phase =
  | { kind: 'idle' }
  | { kind: 'recording' }
  | { kind: 'analyzing' }
  | { kind: 'result'; evaluation: Evaluation; sound: SoundOutcome; correction: string | null; recordingUri: string; profile: SpeakerProfile | null }
  | { kind: 'error'; message: string };

export default function SpeakScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = getPracticeItem(id);
  const rec = useRecorder();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [modelBusy, setModelBusy] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const calibrated = useIsCalibrated(item?.lang ?? 'mandarin');

  if (!item) return <Text style={{ padding: 24, color: t.text }}>Item not found.</Text>;
  const lang = item.lang;

  const playModel = async () => {
    setModelBusy(true);
    setModelError(null);
    try {
      playUri(await synthesize(modelSsml(lang, item.text)));
    } catch (e) {
      setModelError(e instanceof TtsUnavailable && e.reason === 'no-config'
        ? 'Add your Azure key in Settings to hear the native voice.'
        : 'Native voice unavailable right now (offline?).');
    } finally {
      setModelBusy(false);
    }
  };

  const onRecordPress = async () => {
    if (phase.kind === 'recording') {
      setPhase({ kind: 'analyzing' });
      try {
        const uri = await rec.stop();
        const bytes = await new File(uri).bytes();
        const [sound, profile] = await Promise.all([
          assessPronunciation(bytes, item.text, lang),
          loadProfile(lang),
        ]);
        const { evaluation } = analyzeAttempt(bytes, item, profile, sound);
        const correction = evaluation.kind === 'graded' ? buildCorrection(lang, evaluation) : null;
        setPhase({ kind: 'result', evaluation, sound, correction: correction?.text ?? null, recordingUri: uri, profile });
        if (evaluation.kind === 'graded' && !sound.ok && takeUncheckedWarning()) {
          Alert.alert('Sounds not checked', `${SOUND_UNAVAILABLE_COPY[sound.reason]} ${FALSE_PASS_SUFFIX}`);
        }
        if (correction) {
          try { playUri(await synthesize(correction.ssml)); }
          catch { await playModel(); }
        }
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : 'Something went wrong' });
      }
      return;
    }
    try {
      await rec.start();
      setPhase({ kind: 'recording' });
    } catch (e) {
      if (!(e instanceof MicDenied)) setPhase({ kind: 'error', message: 'Could not start recording.' });
    }
  };

  const roman = item.spoken.map((s) => romanizeWithTone(lang, s.base, s.tone)).join(' ');

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: item.english }} />
      <Text style={[styles.hanzi, { color: t.text }]}>{item.text}</Text>
      <Text style={[styles.roman, { color: t.text }]}>{roman}</Text>
      <Text style={{ color: t.muted, textAlign: 'center' }}>{item.english}</Text>

      <View style={styles.buttons}>
        <Btn label={modelBusy ? 'Loading…' : '▶ Native'} onPress={playModel} disabled={modelBusy} />
        {phase.kind === 'result' && <Btn label="▶ Mine" onPress={() => playUri(phase.recordingUri)} />}
      </View>
      {modelError && <Text style={{ color: t.muted, textAlign: 'center' }}>{modelError}</Text>}

      {rec.permission === 'denied' ? (
        <View style={[styles.notice, { backgroundColor: t.card, borderColor: t.bad }]}>
          <Text style={{ color: t.text }}>Sheng needs the microphone to hear you.</Text>
          <Btn label="Open Settings" onPress={() => Linking.openSettings()} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={phase.kind === 'recording' ? 'Stop recording' : 'Record'}
          onPress={onRecordPress}
          disabled={phase.kind === 'analyzing'}
          style={[styles.mic, { backgroundColor: phase.kind === 'recording' ? t.bad : t.accent }]}
        >
          {phase.kind === 'analyzing'
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.micText}>{phase.kind === 'recording' ? '■ Stop' : phase.kind === 'result' ? '● Try again' : '● Speak'}</Text>}
        </Pressable>
      )}

      {phase.kind === 'error' && <Text style={{ color: t.bad, textAlign: 'center' }}>{phase.message}</Text>}

      {phase.kind === 'result' && phase.evaluation.kind === 'retry' && (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Text style={[styles.message, { color: t.text }]}>{RETRY_COPY[phase.evaluation.reason]}</Text>
          {phase.evaluation.reason === 'unsure' && lang === 'cantonese' && !calibrated && (
            <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 16 }}>
              Calibrate your voice so Cantonese level tones can be checked
            </Link>
          )}
        </View>
      )}

      {__DEV__ && phase.kind === 'result' && (
        <View style={styles.buttons}>
          <Btn
            label="Save as correct"
            onPress={() => { void saveStrictnessSample(phase.recordingUri, item.id, 'pass', 'correct', phase.profile); }}
          />
          <Btn
            label="Save as mistake"
            onPress={() => Alert.prompt('What was wrong?', 'e.g. "said ma3", "z instead of zh"', (note) => {
              void saveStrictnessSample(phase.recordingUri, item.id, 'fail', note || 'mistake', phase.profile);
            })}
          />
        </View>
      )}

      {phase.kind === 'result' && phase.evaluation.kind === 'graded' && (
        <View style={{ gap: 14 }}>
          <Text style={[styles.score, { color: phase.correction ? t.bad : phase.evaluation.soundChecked ? t.good : t.text }]}>
            {phase.correction || !phase.evaluation.soundChecked ? `${phase.evaluation.score}` : `${phase.evaluation.score} ✓`}
          </Text>
          {!phase.evaluation.soundChecked && (
            <Text style={{ color: t.muted, textAlign: 'center', fontWeight: '600' }}>{TONES_ONLY_LABEL}</Text>
          )}
          <View style={styles.syllables}>
            {phase.evaluation.verdicts.map((v, i) => <SyllableRow key={i} lang={lang} verdict={v} />)}
          </View>
          {phase.correction && <Text style={[styles.message, { color: t.text }]}>{phase.correction}</Text>}
          <PitchChart verdicts={phase.evaluation.verdicts} width={width - 32} />
          {phase.sound.ok && phase.sound.heard !== undefined && phase.correction && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>{heardAsCopy(phase.sound.heard)}</Text>
          )}
          {!phase.sound.ok && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>{SOUND_UNAVAILABLE_COPY[phase.sound.reason]}</Text>
          )}
        </View>
      )}
    </ScrollView>
  );
}

function Btn({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.btn, { borderColor: t.line, backgroundColor: t.card, opacity: pressed || disabled ? 0.6 : 1 }]}
    >
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  hanzi: { fontSize: 64, textAlign: 'center', marginTop: 8 },
  roman: { fontSize: 22, textAlign: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  btn: { borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
  mic: { alignSelf: 'center', borderRadius: 999, paddingVertical: 18, paddingHorizontal: 40, minWidth: 180, alignItems: 'center' },
  micText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  notice: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 10, alignItems: 'center' },
  message: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
  score: { fontSize: 44, fontWeight: '700', textAlign: 'center' },
  syllables: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
