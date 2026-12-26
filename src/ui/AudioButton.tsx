import { useId } from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { Tap } from './Tap';
import { useTheme } from './theme';
import { stopSpeaking } from '../speech/voice';
import { beginPlaying, endPlaying, isPlaying, MIC, useIsPlaying } from '../speech/nowPlaying';

/**
 * Every play button in Sheng (▶ / 🐢 Slow / ▶ Mine…). The moment it's tapped it fills in and shows ■
 * until the audio has finished; tapping it again stops. Starting another one stops this one.
 * None of them work while the microphone records.
 */
/** Stop a recording that's playing; the player is loaded only if it exists (native audio). */
function stopRecordingPlayback() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('../audio/play') as typeof import('../audio/play')).stopPlayback();
  } catch { /* no player */ }
}

export function AudioButton({ label, play, accessibilityLabel, accent, style, small }: {
  /** e.g. "▶ Mandarin", "🐢 Slow": the first symbol becomes ■ while playing. */
  label: string;
  /** Plays the audio; resolves when it has finished. `stillOn()` turns false once stopped (for multi-step audio). */
  play: (stillOn: () => boolean) => Promise<unknown>;
  accessibilityLabel?: string;
  /** Orange outline (the main play button of a group). */
  accent?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const t = useTheme();
  const id = useId();
  const active = useIsPlaying(id);
  const recording = useIsPlaying(MIC);
  const rest = label.replace(/^\S+\s*/, '');
  const shown = active ? `■ ${rest || 'Stop'}` : label;

  const onPress = () => {
    stopSpeaking();
    stopRecordingPlayback();
    if (active) { endPlaying(id); return; }
    beginPlaying(id);
    Promise.resolve().then(() => play(() => isPlaying(id))).catch(() => {}).finally(() => endPlaying(id));
  };

  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={active ? 'Stop' : accessibilityLabel}
      accessibilityState={{ busy: active }}
      disabled={recording}
      onPress={onPress}
      style={[
        small ? styles.small : styles.btn,
        { borderColor: active || accent ? t.accent : t.line, backgroundColor: active ? t.accent : t.card },
        style,
      ]}
    >
      <Text style={{ color: active ? t.onAccent : accent ? t.accent : t.text, fontWeight: '700' }}>{shown}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  btn: { borderWidth: 1.5, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center' },
  small: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, alignItems: 'center' },
});
