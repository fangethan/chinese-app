import { StyleSheet, Text, View } from 'react-native';
import type { Language } from '../types';
import { getUnit } from '../content/course';
import { speakModel } from '../speech/voice';
import { romanizeWithTone, toneDescription } from '../tones/describe';
import { useTheme } from '../ui/theme';
import { AudioButton } from '../ui/AudioButton';

const INTRO: Record<Language, string> = {
  mandarin: 'Mandarin uses the pitch of your voice to tell words apart. The same sound “ma” said four ways is four different words. The mark over the vowel shows which tone it is.',
  cantonese: 'Cantonese uses the pitch of your voice to tell words apart. The same sound “si” said six ways is six different words. The number after the word shows which tone it is.',
};
const OUTRO: Record<Language, string> = {
  mandarin: 'There’s also a short, light neutral tone with no mark (ma). Listen to each one, then the lesson asks you to say them.',
  cantonese: 'Tones 3, 4 and 6 sit lower in your voice: say them relaxed. Listen to each one, then the lesson asks you to say them.',
};

/** What tones are, with the first tones lesson's own words as examples (shown on that lesson's page). */
export function ToneGuide({ lang }: { lang: Language }) {
  const t = useTheme();
  const examples = getUnit(lang === 'mandarin' ? 'm0-u1' : 'c0-u1')?.items ?? [];
  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>
      <Text style={[styles.heading, { color: t.text }]}>How tones work</Text>
      <Text style={{ color: t.text, lineHeight: 21 }}>{INTRO[lang]}</Text>
      {examples.map((i) => {
        const s = i.spoken[0];
        const roman = romanizeWithTone(lang, s.base, s.tone);
        return (
          <View key={i.id} style={styles.row}>
            <Text style={[styles.han, { color: t.text }]}>{i.text}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 18, fontWeight: '600' }}>{roman}</Text>
              <Text style={{ color: t.muted }}>{toneDescription(lang, s.tone)} · {i.english}</Text>
            </View>
            <AudioButton small label="▶" accessibilityLabel={`Play ${roman}`} play={() => speakModel(i.text, lang)} />
          </View>
        );
      })}
      <Text style={{ color: t.muted, lineHeight: 20 }}>{OUTRO[lang]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  heading: { fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  han: { fontSize: 26, minWidth: 36 },
});
