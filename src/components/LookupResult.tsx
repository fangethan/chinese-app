import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { DictEntry } from '../lookup/dictionary';
import { cantoneseFor } from '../lookup/cantonese';
import { speakModel, VoiceUnavailable } from '../speech/voice';
import { noVoiceCopy } from '../feedback/copy';
import { logEvent } from '../diagnostics/log';
import { AudioButton } from '../ui/AudioButton';
import { romanizeWithTone } from '../tones/describe';
import { applyMandarinSandhi } from '../tones/sandhi';
import { useTheme } from '../ui/theme';
import type { Language, Tone } from '../types';
import { Tap } from '../ui/Tap';

/** Max characters for Practise saying it (the scorer can't split long free text reliably). */
const PRACTISE_MAX = 6;

/** "xi3 shou3 jian1" → "xí shǒu jiān": the tones as they're said, like the lessons and the voice. */
export function pinyinMarks({ simplified, pinyin }: Pick<DictEntry, 'simplified' | 'pinyin'>): string {
  const syllables = pinyin.split(' ').map((p, i) => {
    const m = /^([a-zü]+)([1-5])$/i.exec(p.replace(/v/g, 'ü'));
    return { char: simplified[i], base: m ? m[1].toLowerCase() : p, tone: (m ? Number(m[2]) : 5) as Tone };
  });
  return applyMandarinSandhi(syllables).map((s) => romanizeWithTone('mandarin', s.base, s.tone)).join(' ');
}

/** Numbered romanisation usable for scoring, or null if it doesn't line up with the characters. */
function practisable(text: string, roman: string): boolean {
  const n = [...text].length;
  const parts = roman.trim().split(/\s+/);
  return n > 0 && n <= PRACTISE_MAX && parts.length === n && parts.every((p) => /^[a-zü]+[1-6]$/.test(p.toLowerCase()));
}

function practise(lang: Language, text: string, roman: string, english: string) {
  router.push({ pathname: '/practice/custom', params: { lang, text, roman: roman.toLowerCase(), english } });
}

export function LookupResult({ entry, saved, onToggleSave }: { entry: DictEntry; saved: boolean; onToggleSave: () => void }) {
  const t = useTheme();
  const canto = cantoneseFor(entry);
  const english = entry.english.slice(0, 3).join('; ');
  const [voiceError, setVoiceError] = useState<Partial<Record<Language, string>>>({});
  const play = (lang: Language, slow: boolean) => {
    setVoiceError((e) => ({ ...e, [lang]: undefined }));
    const [text, roman] = lang === 'mandarin' ? [entry.simplified, entry.pinyin] : [canto.text, canto.jyutping];
    return speakModel(text, lang, { slow, roman }).catch((e: unknown) => {
      logEvent('voice', { lang, where: 'lookup', error: e instanceof Error ? e.message : String(e) });
      setVoiceError((v) => ({ ...v, [lang]: e instanceof VoiceUnavailable ? noVoiceCopy(lang) : 'The voice didn’t play. Try again.' }));
    });
  };
  const small = (label: string, a11y: string, onPress: () => Promise<unknown>) => (
    <AudioButton key={a11y} small label={label} accessibilityLabel={a11y} play={onPress} />
  );

  return (
    <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>
      <View style={styles.head}>
        <Text style={{ color: t.text, flex: 1 }}>{english}</Text>
        <Tap accessibilityRole="button" accessibilityLabel={saved ? 'Remove from My words' : 'Save to My words'} onPress={onToggleSave}>
          <Text style={{ color: saved ? t.accent : t.text, fontWeight: '600' }}>{saved ? '★ Saved' : '☆ Save'}</Text>
        </Tap>
      </View>
      <View style={styles.langs}>
        <View style={styles.col}>
          <Text style={[styles.label, { color: t.muted }]}>Mandarin</Text>
          <Text style={[styles.hanzi, { color: t.text }]}>{entry.simplified}</Text>
          <Text style={{ color: t.text, fontSize: 17 }}>{pinyinMarks(entry)}</Text>
          <View style={styles.row}>
            {small('▶', 'Play Mandarin', () => play('mandarin', false))}
            {small('🐢 Slow', 'Play Mandarin slowly', () => play('mandarin', true))}
          </View>
          {voiceError.mandarin && <Text style={{ color: t.bad, marginTop: 4 }}>{voiceError.mandarin}</Text>}
          {practisable(entry.simplified, entry.pinyin) && (
            <Tap accessibilityRole="button" onPress={() => practise('mandarin', entry.simplified, entry.pinyin, english)}>
              <Text style={{ color: t.accent, marginTop: 4 }}>Practise saying it</Text>
            </Tap>
          )}
        </View>
        <View style={styles.col}>
          <Text style={[styles.label, { color: t.muted }]}>Cantonese{canto.spoken ? '' : ' · written'}</Text>
          <Text style={[styles.hanzi, { color: t.text }]}>{canto.text}</Text>
          <Text style={{ color: t.text, fontSize: 17 }}>{canto.jyutping}</Text>
          <View style={styles.row}>
            {small('▶', 'Play Cantonese', () => play('cantonese', false))}
            {small('🐢 Slow', 'Play Cantonese slowly', () => play('cantonese', true))}
          </View>
          {voiceError.cantonese && <Text style={{ color: t.bad, marginTop: 4 }}>{voiceError.cantonese}</Text>}
          {canto.spoken && practisable(canto.text, canto.jyutping) && (
            <Tap accessibilityRole="button" onPress={() => practise('cantonese', canto.text, canto.jyutping, english)}>
              <Text style={{ color: t.accent, marginTop: 4 }}>Practise saying it</Text>
            </Tap>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  head: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  langs: { flexDirection: 'row', gap: 12 },
  col: { flex: 1, gap: 4 },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  hanzi: { fontSize: 30 },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
  small: { borderWidth: 1, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 12 },
});
