import { Text } from 'react-native';
import { PrimaryButton } from '../ui/PrimaryButton';
import { Tap } from '../ui/Tap';
import { useTheme } from '../ui/theme';
import { MIC, useIsPlaying } from '../speech/nowPlaying';
import type { SpeakResult } from './SpeakPanel';

/**
 * Continue, once there's an answer. Until then Skip, which counts as not known yet: a lesson or test must not be a dead
 * end with no microphone, on a quiet train, or for a word you don't know. Not while recording: it's right under Stop.
 */
export function ContinueButton({ answer, onContinue }: { answer: SpeakResult | null; onContinue: (answer: SpeakResult) => void }) {
  const t = useTheme();
  const recording = useIsPlaying(MIC);
  if (answer) return <PrimaryButton label="Continue" onPress={() => onContinue(answer)} />;
  return (
    <Tap accessibilityRole="button" disabled={recording} onPress={() => onContinue({ outcome: 'wrong', tonesOnly: false })} style={{ alignSelf: 'center', padding: 10 }}>
      <Text style={{ color: t.muted, fontSize: 16 }}>Skip</Text>
    </Tap>
  );
}
