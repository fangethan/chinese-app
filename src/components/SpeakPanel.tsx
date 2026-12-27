import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Link } from 'expo-router';
import type { PracticeItem } from '../content/types';
import type { Outcome } from '../lessons/session';
import { useRecorder, MicDenied } from '../audio/useRecorder';
import { readRecording } from '../audio/readRecording';
import { playUriToEnd, stopPlayback } from '../audio/play';
import { checkSounds, prepareCheck } from '../speech/recognize';
import { speakModel, speakParts, stopSpeaking, VoiceDidNotStart, VoiceUnavailable } from '../speech/voice';
import { analyzeAttempt } from '../feedback/analyze';
import { buildCorrection } from '../feedback/correction';
import { passes } from '../feedback/evaluate';
import { loadProfile } from '../state/calibration';
import { useIsCalibrated } from '../state/useIsCalibrated';
import { romanize } from '../tones/describe';
import { SyllableRow } from './SyllableRow';
import { PitchChart } from './PitchChart';
import { useTheme } from '../ui/theme';
import type { Evaluation, SoundOutcome, SpeakerProfile, SyllableVerdict } from '../types';
import { FALSE_PASS_SUFFIX, heardAsCopy, HEARD_RIGHT_COPY, MIC_DID_NOT_START, noVoiceCopy, RETRY_COPY, retryCopy, SOUND_UNAVAILABLE_COPY, TONES_ONLY_LABEL, TONES_UNCLEAR_COPY } from '../feedback/copy';
import { takeUncheckedWarning } from '../feedback/uncheckedWarning';
import { saveStrictnessSample } from '../dev/strictnessCapture';
import { matchAnswer } from '../lessons/openAnswer';
import { logEvent } from '../diagnostics/log';
import { AudioButton } from '../ui/AudioButton';
import { Tap } from '../ui/Tap';
import { transcriptOutcome } from '../feedback/transcript';
import { confusionsFrom } from '../weakspots/confusions';
import { recordAttempt } from '../weakspots/store';
import { MicHelp } from './MicHelp';
import { SecondaryButton } from '../ui/SecondaryButton';

type Phase =
  | { kind: 'idle' }
  | { kind: 'recording' }
  | { kind: 'waiting' }
  | { kind: 'result'; evaluation: Evaluation; sound: SoundOutcome; correction: string | null; recordingUri: string; profile: SpeakerProfile | null; target: PracticeItem; matched: 'match' | 'attempt' | null; heard: string }
  | { kind: 'error'; message: string };

export type SpeakMode = 'say' | 'recall' | 'shadow';
/** `score`: the graded attempt's score (0–100), when there was one. `hinted`: Recall it, with 💡 Hint used first. */
export interface SpeakResult { outcome: Outcome; tonesOnly: boolean; score?: number; hinted?: boolean }

/**
 * The speak-and-feedback panel shared by free practice and lessons.
 * - say: word, romanisation and native voice shown up front.
 * - recall: English only until the first graded attempt (say it from memory), or until 💡 Hint is tapped.
 * - shadow: the native voice plays once by itself; repeat straight away.
 */
export function SpeakPanel({ item, mode = 'say', onResult, once = false, answers, hints = true, onBusyChange }: {
  item: PracticeItem; mode?: SpeakMode; onResult?: (r: SpeakResult) => void;
  /** Lessons and tests: one graded answer per exercise. Trying again afterwards is practice and isn't reported. */
  once?: boolean;
  /**
   * Answer it your way (design §7k): the accepted answers; `item` is the example.
   * The learner's answer is graded against whichever accepted answer they said.
   */
  answers?: PracticeItem[];
  /** Offer 💡 Hint (Recall it), 💡 Ideas and example answers (Answer your way). Off in tests: they'd give the answer away. */
  hints?: boolean;
  /** Told when recording or checking starts and stops (so nothing else uses the microphone meanwhile). */
  onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const rec = useRecorder();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [modelError, setModelError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(mode !== 'recall' && !answers);
  const [hinted, setHinted] = useState(false);
  /** Answer your way, switched to the example (no transcript to tell which answer was said). */
  const [guided, setGuided] = useState(!answers);
  const [ideas, setIdeas] = useState(false);
  const [openMessage, setOpenMessage] = useState<string | null>(null);
  const calibrated = useIsCalibrated(item.lang);
  const lang = item.lang;
  const alive = useRef(true);
  /** Guards Stop against a double tap (two analyses would record the attempt twice). */
  const stopping = useRef(false);
  /**
   * Bumped by anything that plays or records: a ▶ Both still waiting for the voice to finish only plays
   * your recording if nothing else started since (so it can't play into a new recording or over itself).
   */
  const playRun = useRef(0);
  /** `once`: the graded answer has been reported; later attempts are practice. */
  const answered = useRef(false);
  const [practising, setPractising] = useState(false);
  /** The spoken explanation of a mistake is playing (it can be skipped). */
  const [explaining, setExplaining] = useState(false);
  const report = (r: SpeakResult) => {
    if (once && answered.current) return;
    if (once && r.outcome !== 'retry') { answered.current = true; setPractising(true); }
    onResult?.(r);
  };
  /** Stop whatever is playing and claim the speaker; returns this run's number. */
  const takeSpeaker = () => {
    playRun.current += 1; // before stopSpeaking(): a cancelled voice resolves, and its follow-up must see it's stale
    stopSpeaking();
    stopPlayback();
    return playRun.current;
  };
  useEffect(() => () => {
    // Leaving the exercise: ignore any result still being analysed, and stop the voice.
    alive.current = false;
    stopSpeaking();
    stopPlayback();
  }, []);


  const busy = phase.kind === 'recording' || phase.kind === 'waiting';
  useEffect(() => {
    onBusyChange?.(busy);
    // report only when busy changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const playModel = async () => {
    takeSpeaker();
    setModelError(null);
    try {
      await speakModel(phase.kind === 'result' ? phase.target.text : item.text, lang);
    } catch (e) {
      logEvent('voice', { lang, error: e instanceof Error ? e.constructor.name + ': ' + e.message : String(e) });
      setModelError(e instanceof VoiceUnavailable ? noVoiceCopy(lang)
        : e instanceof VoiceDidNotStart ? 'The voice didn’t play. Turn the volume up and try again.'
        : 'The native voice couldn’t play. Try again.');
    }
  };

  useEffect(() => {
    // Shadow it: play once when the exercise appears. A failure here is silent;
    // ▶ Native shows the reason when tapped.
    if (mode === 'shadow') speakModel(item.text, lang).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRecordPress = async () => {
    if (phase.kind === 'recording') {
      if (stopping.current) return;
      stopping.current = true;
      setPhase({ kind: 'waiting' });
      try {
        const uri = await rec.stop();
        const bytes = await readRecording(uri);
        const [heardSound, profile] = await Promise.all([
          checkSounds(uri, item.text, lang),
          loadProfile(lang),
        ]);
        if (!alive.current) return;
        let target = item;
        let sound = heardSound;
        let matched: 'match' | 'attempt' | null = null;
        let heardText = '';
        if (answers && !guided) {
          // Answer your way: find which accepted answer was said, then grade that one. Never judge meaning.
          if (!heardSound.ok) {
            setGuided(true);
            setRevealed(true);
            setOpenMessage(heardSound.reason === 'offline'
              ? `Answering your own way needs internet, so HoneyTalk can hear which answer you chose. Say the example instead: ${item.text}`
              : `${SOUND_UNAVAILABLE_COPY[heardSound.reason]} HoneyTalk can’t tell which answer you chose. Say the example instead: ${item.text}`);
            setPhase({ kind: 'idle' });
            report({ outcome: 'retry', tonesOnly: false });
            return;
          }
          // The raw transcript: checkSounds has already cleaned it against the example (e.g. "2" → 二, not 两).
          const raw = heardSound.raw ?? heardSound.heard ?? '';
          const heard = heardSound.heard ?? '';
          const m = matchAnswer(raw, answers);
          if (m.kind === 'none') {
            // The sound check makes a word up out of silence: only the recording tells that nothing was said.
            const { evaluation: said } = analyzeAttempt(bytes, m.closest, profile, heardSound);
            const silent = !heard || (said.kind === 'retry' && said.reason === 'silence');
            // Diagnostics: an answer that isn't on the list shows which natural answers are missing.
            logEvent('speech', { lang, mode: 'open', expected: m.closest.text, heard, ok: true, outcome: silent ? 'silence' : 'not-listed' });
            setOpenMessage(silent ? RETRY_COPY.silence : hints
              ? `I heard ${heard}. That’s not an answer I can check. Try one like ${m.closest.text}.`
              : `I heard ${heard}. That’s not one of the answers. Listen again and try once more.`);
            setPhase({ kind: 'idle' });
            report({ outcome: 'retry', tonesOnly: false });
            return;
          }
          target = m.item;
          matched = m.kind;
          heardText = heard;
          sound = transcriptOutcome(raw, target.text, lang);
        }
        const { evaluation } = analyzeAttempt(bytes, target, profile, sound);
        // Diagnostics: the words expected and heard, never the recording.
        logEvent('speech', {
          lang, mode, expected: target.text,
          heard: sound.ok ? sound.heard : undefined,
          ok: sound.ok, reason: sound.ok ? undefined : sound.reason,
          outcome: evaluation.kind === 'graded' ? (passes(evaluation) ? 'correct' : 'wrong') : 'retry',
          retry: evaluation.kind === 'retry' ? evaluation.reason : undefined,
          tonesOnly: evaluation.kind === 'graded' ? !evaluation.soundChecked : undefined,
          score: evaluation.kind === 'graded' ? evaluation.score : undefined,
        });
        const correction = evaluation.kind === 'graded' ? buildCorrection(lang, evaluation) : null;
        setPhase({ kind: 'result', evaluation, sound, correction: correction?.text ?? null, recordingUri: uri, profile, target, matched, heard: heardText });
        if (evaluation.kind === 'graded') {
          setRevealed(true);
          recordAttempt(lang, confusionsFrom(target, evaluation, sound)).catch(() => {});
          report({ outcome: passes(evaluation) ? 'correct' : 'wrong', tonesOnly: !evaluation.soundChecked, score: evaluation.score, hinted });
        } else {
          report({ outcome: 'retry', tonesOnly: false });
        }
        if (evaluation.kind === 'graded' && !sound.ok && takeUncheckedWarning()) {
          Alert.alert('Sounds not checked', `${SOUND_UNAVAILABLE_COPY[sound.reason]} ${FALSE_PASS_SUFFIX}`);
        }
        if (correction && correction.spoken.length > 0) {
          // If speaking fails, the written correction is still on screen.
          setExplaining(true);
          speakParts(correction.spoken).catch(() => {}).finally(() => { if (alive.current) setExplaining(false); });
        }
      } catch (e) {
        if (!alive.current) return;
        logEvent('error', { where: 'speak', message: e instanceof Error ? e.message : String(e) });
        setPhase({ kind: 'error', message: e instanceof Error ? e.message : 'Something went wrong' });
      } finally {
        stopping.current = false;
      }
      return;
    }
    try {
      setOpenMessage(null);
      playRun.current += 1; // a ▶ Both waiting on the voice must not play into this recording
      setPhase({ kind: 'waiting' }); // the microphone can take a moment to start
      await rec.start();
      setPhase({ kind: 'recording' });
      prepareCheck(lang).catch(() => {}); // gets ready while they speak; if it can't, the check itself says so
    } catch (e) {
      if (e instanceof MicDenied) { setPhase({ kind: 'idle' }); return; }
      logEvent('error', { where: 'record', message: e instanceof Error ? e.message : String(e) });
      setPhase({ kind: 'error', message: MIC_DID_NOT_START });
    }
  };

  // What's shown: the answer the learner chose (Answer your way), else the item.
  const shown = phase.kind === 'result' ? phase.target : item;
  const openMode = !!answers && !guided;
  // A few varied examples for 💡 Ideas.
  const ideaList = answers
    ? [...new Set([0, 1, 2, 3].map((k) => Math.floor((k * answers.length) / 4)))].map((i) => answers[i])
    : [];

  const calibrateLink = lang === 'cantonese' && calibrated === false && (
    <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 16, textAlign: 'center' }}>
      Calibrate your voice so Cantonese level tones can be checked
    </Link>
  );

  return (
    <View style={styles.page}>
      {revealed && <Text style={[styles.hanzi, { color: t.text }]}>{shown.text}</Text>}
      {revealed && <Text style={[styles.roman, { color: t.text }]}>{romanize(shown)}</Text>}
      <Text style={[{ color: revealed ? t.muted : t.text, textAlign: 'center' }, !revealed && styles.prompt]}>{item.english}</Text>
      {!revealed && !openMode && <Text style={{ color: t.muted, textAlign: 'center' }}>Say it in {lang === 'mandarin' ? 'Mandarin' : 'Cantonese'}</Text>}
      {!revealed && !openMode && hints && (
        <View style={styles.buttons}>
          <SecondaryButton label="💡 Hint" accessibilityLabel="Hint: show how to say it" disabled={busy} onPress={() => { setHinted(true); setRevealed(true); }} />
        </View>
      )}
      {openMode && phase.kind !== 'result' && (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ color: t.muted, textAlign: 'center', fontWeight: '600' }}>{hints ? 'Answer your way' : 'Answer aloud'}</Text>
          {hints && <SecondaryButton label="💡 Ideas" onPress={() => setIdeas((v) => !v)} />}
          {ideas && ideaList.map((a) => (
            <Text key={a.id} style={{ color: t.muted, textAlign: 'center' }}>
              {a.text}  {romanize(a)}
            </Text>
          ))}
        </View>
      )}
      {phase.kind === 'result' && phase.evaluation.kind === 'graded' && phase.matched === 'match' && (
        <Text style={{ color: t.text, textAlign: 'center', fontWeight: '600' }}>You said: {phase.target.text}</Text>
      )}
      {phase.kind === 'result' && phase.evaluation.kind === 'graded' && phase.matched === 'attempt' && (
        <View style={{ gap: 4 }}>
          <Text style={{ color: t.text, textAlign: 'center', fontWeight: '600' }}>I heard: {phase.heard}</Text>
          <Text style={{ color: t.muted, textAlign: 'center' }}>Checked against: {phase.target.text}</Text>
        </View>
      )}
      {openMessage && <Text style={[styles.message, { color: t.text }]}>{openMessage}</Text>}

      <View style={styles.buttons}>
        {revealed && <AudioButton label="▶ Native" play={playModel} />}
        {revealed && <AudioButton label="🐢 Slow" accessibilityLabel="Play slowly" play={() => { takeSpeaker(); return speakModel(phase.kind === 'result' ? phase.target.text : item.text, lang, { slow: true }); }} />}
        {phase.kind === 'result' && <AudioButton label="▶ Mine" play={() => { takeSpeaker(); return playUriToEnd(phase.recordingUri); }} />}
        {phase.kind === 'result' && mode === 'shadow' && (
          // Shadowing: the native line, then yours straight after, to compare (design §7p).
          <AudioButton label="▶ Both" play={async (stillOn) => {
            const uri = phase.recordingUri;
            const run = takeSpeaker();
            try {
              await speakModel(phase.target.text, lang);
              if (stillOn() && alive.current && run === playRun.current) await playUriToEnd(uri);
            } catch {
              if (alive.current) setModelError('The voice didn’t play. Turn the volume up and try again.');
            }
          }} />
        )}
      </View>
      {modelError && <Text style={{ color: t.muted, textAlign: 'center' }}>{modelError}</Text>}

      {rec.permission === 'denied' ? (
        <View style={[styles.notice, { backgroundColor: t.card, borderColor: t.bad }]}>
          <MicHelp />
        </View>
      ) : (
        <Tap
          accessibilityRole="button"
          accessibilityLabel={phase.kind === 'recording' ? 'Stop recording' : 'Record'}
          onPress={() => { void onRecordPress(); }}
          disabled={phase.kind === 'waiting'}
          style={[styles.mic, { backgroundColor: phase.kind === 'recording' ? t.bad : t.accent }]}
        >
          {phase.kind === 'waiting'
            ? <ActivityIndicator color="#fff" />
            : <Text style={[styles.micText, { color: phase.kind === 'recording' ? '#fff' : t.onAccent }]}>{phase.kind === 'recording' ? '■ Stop' : phase.kind === 'result' ? '● Try again' : '● Speak'}</Text>}
        </Tap>
      )}

      {explaining && phase.kind === 'result' && (
        <SecondaryButton label="Skip explanation" onPress={() => { stopSpeaking(); setExplaining(false); }} />
      )}

      {practising && phase.kind !== 'recording' && (
        <Text style={{ color: t.muted, textAlign: 'center' }}>Practice: your first answer is the one that counts.</Text>
      )}

      {phase.kind === 'error' && <Text style={{ color: t.bad, textAlign: 'center' }}>{phase.message}</Text>}

      {phase.kind === 'result' && phase.evaluation.kind === 'retry' && (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Text style={[styles.message, { color: t.text }]}>{retryCopy(phase.evaluation.reason, phase.sound)}</Text>
          {phase.evaluation.reason === 'unsure' && calibrateLink}
        </View>
      )}

      {__DEV__ && phase.kind === 'result' && (
        <View style={styles.buttons}>
          <SecondaryButton
            label="Save as correct"
            onPress={() => { void saveStrictnessSample(phase.recordingUri, item.id, 'pass', 'correct', phase.profile); }}
          />
          <SecondaryButton
            label="Save as mistake"
            onPress={() => Alert.prompt('What was wrong?', 'e.g. "said ma3", "z instead of zh"', (note) => {
              void saveStrictnessSample(phase.recordingUri, item.id, 'fail', note || 'mistake', phase.profile);
            })}
          />
        </View>
      )}

      {phase.kind === 'result' && phase.evaluation.kind === 'graded' && (
        <View style={{ gap: 14 }}>
          <Text style={[styles.score, { color: !passes(phase.evaluation) ? t.bad : phase.evaluation.soundChecked ? t.good : t.text }]}>
            {!passes(phase.evaluation) || !phase.evaluation.soundChecked ? rightCount(phase.evaluation.verdicts) : `${rightCount(phase.evaluation.verdicts)} ✓`}
          </Text>
          {phase.evaluation.soundChecked && (
            <Text style={{ color: t.muted, textAlign: 'center', fontWeight: '600' }}>Sounds: {soundPercent(phase.evaluation.verdicts)}%</Text>
          )}
          {!phase.evaluation.soundChecked && (
            <Text style={{ color: t.muted, textAlign: 'center', fontWeight: '600' }}>{TONES_ONLY_LABEL}</Text>
          )}
          <View style={styles.syllables}>
            {phase.evaluation.verdicts.map((v, i) => <SyllableRow key={i} lang={lang} verdict={v} />)}
          </View>
          {phase.correction && <Text style={[styles.message, { color: t.text }]}>{phase.correction}</Text>}
          {phase.evaluation.verdicts.every((v) => v.tone.status === 'unsure') ? (
            <>
              <Text style={[styles.message, { color: t.text }]}>{calibrateLink ? HEARD_RIGHT_COPY : TONES_UNCLEAR_COPY}</Text>
              {calibrateLink}
            </>
          ) : <PitchChart verdicts={phase.evaluation.verdicts} width={width - 32} calibrated={!!phase.profile?.calibrated} />}
          {phase.sound.ok && phase.sound.heard !== undefined && soundPercent(phase.evaluation.verdicts) < 100 && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>{heardAsCopy(phase.sound.heard, passes(phase.evaluation))}</Text>
          )}
          {!phase.sound.ok && (
            <Text style={{ color: t.muted, textAlign: 'center' }}>{SOUND_UNAVAILABLE_COPY[phase.sound.reason]}</Text>
          )}
        </View>
      )}
    </View>
  );
}

/** The headline: how many syllables were right, e.g. "2 of 3 right". */
const rightCount = (verdicts: SyllableVerdict[]) => `${verdicts.filter((v) => v.pass).length} of ${verdicts.length} right`;
/** How clearly the sounds (not the tones) were said, averaged over the syllables. */
const soundPercent = (verdicts: SyllableVerdict[]) =>
  Math.round(verdicts.reduce((a, v) => a + (v.sound?.accuracy ?? 0), 0) / verdicts.length);

const styles = StyleSheet.create({
  page: { gap: 14 },
  prompt: { fontSize: 26, fontWeight: '600', marginTop: 24 },
  hanzi: { fontSize: 64, textAlign: 'center', marginTop: 8 },
  roman: { fontSize: 22, textAlign: 'center' },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  mic: { alignSelf: 'center', borderRadius: 999, paddingVertical: 18, paddingHorizontal: 40, minWidth: 180, alignItems: 'center' },
  micText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  notice: { borderWidth: 1.5, borderRadius: 14, padding: 14, gap: 10, alignItems: 'center' },
  message: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
  score: { fontSize: 44, fontWeight: '700', textAlign: 'center' },
  syllables: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
});
