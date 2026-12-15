import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { cardMeaning, loadDictionary, lookupChinese, searchEnglish, segment, toSimplified, type DictEntry } from '../../lookup/dictionary';
import { cantoneseCode, prepareTranslations, translate, type TranslateResult } from '../../lookup/translate';
import { pickPhoto, readChineseLines } from '../../lookup/ocr';
import { cantoneseFor, jyutpingOf } from '../../lookup/cantonese';
import { breakDownEnglish, didYouMean, properCase, type EnglishPiece } from '../../lookup/englishBreakdown';
import { speakModel, VoiceUnavailable } from '../../speech/voice';
import { noVoiceCopy } from '../../feedback/copy';
import { AudioButton } from '../../ui/AudioButton';
import { Tap } from '../../ui/Tap';
import type { Language } from '../../types';
import { LookupResult, pinyinMarks } from '../../components/LookupResult';
import { loadMyWords, toggleMyWord, type MyWord } from '../../state/myWords';
import { mandarinReading } from '../../content/course/verify';
import { SecondaryButton } from '../../ui/SecondaryButton';
import { myWordItems } from '../../review/deck';
import { useTheme } from '../../ui/theme';
import { logEvent } from '../../diagnostics/log';

const HAN = /\p{Script=Han}/u;

type View_ =
  | { kind: 'idle' }
  | { kind: 'words'; results: DictEntry[] }
  | { kind: 'sentence'; source: string; mandarin: TranslateResult; cantonese: TranslateResult & { written?: boolean }; pieces: EnglishPiece[]; phrase?: MyWord; fix: string | null }
  | { kind: 'chinese'; text: string; english: TranslateResult }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'camera-denied' }
  | { kind: 'message'; text: string };

/** A language pair whose translation model isn't downloaded yet. */
type Download = { from: string; to: string; label: string };
const labelFor = (to: string) => (to === 'en' ? 'English' : to === 'zh-Hans' ? 'Mandarin' : 'Cantonese');

/** The words typed (3+ letters), so a word card shows the meaning that was asked for ("oolong", not "black dragon"). */
const typedWords = (english: string) => english.match(/[A-Za-z]{3,}/g) ?? [];

const TRANSLATION_COPY: Record<string, string> = {
  'unsupported-ios': 'Sentence translation needs iOS 18 or later. Word lookup still works.',
  'needs-download': 'To translate sentences offline, download this language once (free, from Apple).',
  unavailable: 'Translation isn’t available for this language on this iPhone.',
  error: 'Translation didn’t work this time. The word-by-word breakdown is below.',
};

const asWord = (e: DictEntry): MyWord => ({
  simplified: e.simplified, traditional: e.traditional, pinyin: e.pinyin, jyutping: jyutpingOf(e.traditional), english: e.english[0] ?? '',
});

/**
 * A whole translated sentence as one saved item, without punctuation or spaces, so it can be practised in review.
 * Undefined when review couldn't use it in either language (too long, Latin letters, digits).
 */
const asPhrase = (english: string, mandarin: string, cantonese: string): MyWord | undefined => {
  const clean = (text: string) => text.replace(/[\p{P}\s]/gu, '');
  const [m, c] = [clean(mandarin), clean(cantonese)];
  const phrase = { simplified: m, traditional: c, pinyin: mandarinReading(m).join(' '), jyutping: jyutpingOf(c), english };
  return (['mandarin', 'cantonese'] as const).some((lang) => myWordItems(lang, [phrase]).length > 0) ? phrase : undefined;
};

/** Look it up (design §7h): English or Chinese in, or a photo of Chinese text; pronunciation in both languages. */
export default function Lookup() {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View_>({ kind: 'idle' });
  const [open, setOpen] = useState<DictEntry | null>(null);
  const [myWords, setMyWords] = useState<MyWord[]>([]);
  const [downloads, setDownloads] = useState<Download[]>([]);
  const [downloadError, setDownloadError] = useState(false);
  const [sayError, setSayError] = useState<string | null>(null);
  const [dictReady, setDictReady] = useState(false);
  /** Only the newest search may update the screen. */
  const request = useRef(0);

  useEffect(() => {
    loadMyWords().then(setMyWords).catch(() => {});
    // Start loading the dictionary as soon as the page opens.
    loadDictionary().then(() => setDictReady(true)).catch(() => setDictReady(true));
  }, []);

  const needs = (r: TranslateResult, from: string, to: string): Download[] =>
    !r.ok && r.reason === 'needs-download' ? [{ from, to, label: labelFor(to) }] : [];

  const isSaved = (e: Pick<MyWord, 'simplified' | 'pinyin'>) => myWords.some((w) => w.simplified === e.simplified && w.pinyin === e.pinyin);
  const toggle = async (e: DictEntry) => setMyWords(await toggleMyWord(asWord(e)));
  const savePhrase = (p: MyWord) => (
    <SecondaryButton
      label={isSaved(p) ? '★ Saved' : '☆ Save phrase'}
      accessibilityLabel={isSaved(p) ? 'Remove phrase from My words' : 'Save phrase to My words'}
      onPress={async () => setMyWords(await toggleMyWord(p))}
    />
  );

  const showChinese = async (text: string, id = ++request.current) => {
    setBusy(true);
    setDownloads([]);
    try {
      await loadDictionary();
      const hasTrad = segment(text).some((x) => x.entry && x.entry.traditional === x.word && x.entry.simplified !== x.word);
      const from = hasTrad ? 'zh-Hant' : 'zh-Hans';
      const english = await translate(text, from, 'en');
      if (id !== request.current) return;
      setDownloads(needs(english, from, 'en'));
      setOpen(null);
      setView({ kind: 'chinese', text, english });
    } catch (e) {
      logEvent('error', { where: 'lookup', message: e instanceof Error ? e.message : String(e) });
      if (id === request.current) setView({ kind: 'message', text: 'Something went wrong. Try again.' });
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  const run = async (q: string) => {
    const text = q.trim();
    const id = ++request.current;
    setDownloads([]);
    setDownloadError(false);
    if (!text) { setView({ kind: 'idle' }); setBusy(false); return; }
    if (HAN.test(text)) { await showChinese(text, id); return; }
    setBusy(true);
    try {
      await loadDictionary();
      const hits = searchEnglish(text, 5);
      const wordsCount = text.split(/\s+/).length;
      if (hits.length > 0 && wordsCount <= 2) {
        if (id !== request.current) return;
        setOpen(null);
        setView({ kind: 'words', results: hits });
        return;
      }
      const asked = properCase(text); // names capitalised, or the translator spells them out by sound
      const raw = await translate(asked, 'en', 'zh-Hans');
      // Apple sometimes mixes character styles (烏龙): the Mandarin box is all simplified, so its words are found.
      const mandarin = raw.ok ? { ...raw, text: toSimplified(raw.text) } : raw;
      const yue = await cantoneseCode();
      const cantoTo = yue ?? 'zh-Hant';
      const cantonese = { ...(await translate(asked, 'en', cantoTo)), written: !yue };
      if (id !== request.current) return;
      setDownloads([...needs(mandarin, 'en', 'zh-Hans'), ...needs(cantonese, 'en', cantoTo)]);
      setOpen(null);
      const phrase = mandarin.ok && cantonese.ok ? asPhrase(text, mandarin.text, cantonese.text) : undefined;
      const pieces = breakDownEnglish(text);
      // The wider spelling scan only when the breakdown already found an unknown or misspelled word.
      const fix = pieces.some((p) => !p.entry || p.suggested) ? didYouMean(text) : null;
      setView({ kind: 'sentence', source: text, mandarin, cantonese, pieces, phrase, fix });
    } catch (e) {
      logEvent('error', { where: 'lookup', message: e instanceof Error ? e.message : String(e) });
      if (id === request.current) setView({ kind: 'message', text: 'Something went wrong. Try again.' });
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  const fromPhoto = async (source: 'camera' | 'library') => {
    const uri = await pickPhoto(source);
    if (uri === 'denied') { setView({ kind: 'camera-denied' }); return; }
    if (!uri) return;
    const id = ++request.current;
    setBusy(true);
    try {
      const lines = await readChineseLines(uri);
      if (id !== request.current) return;
      setView(lines.length ? { kind: 'lines', lines } : { kind: 'message', text: 'No Chinese text found in that photo.' });
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  /** One tap downloads every language still missing (iOS shows its own prompt for each). */
  const downloadAll = async () => {
    setBusy(true);
    setDownloadError(false);
    const ok = await prepareTranslations(downloads.map((d) => [d.from, d.to]));
    setBusy(false);
    if (ok) void run(query);
    else setDownloadError(true); // keep what's on screen
  };

  const say = (text: string, lang: Language, slow: boolean) => {
    setSayError(null);
    return speakModel(text, lang, { slow }).catch((e: unknown) => {
      logEvent('voice', { lang, where: 'lookup-all', error: e instanceof Error ? e.message : String(e) });
      setSayError(e instanceof VoiceUnavailable ? noVoiceCopy(lang) : 'The voice didn’t play. Try again.');
    });
  };
  /** ▶ and 🐢 Slow for a whole piece of Chinese in one language. */
  const sayRow = (text: string, lang: Language) => {
    const name = lang === 'mandarin' ? 'Mandarin' : 'Cantonese';
    return (
      <View style={styles.sayPair}>
        <AudioButton accent label={`▶ ${name}`} accessibilityLabel={`Say it all in ${name}`} play={() => say(text, lang, false)} />
        <AudioButton label="🐢 Slow" accessibilityLabel={`Say it all in ${name} slowly`} play={() => say(text, lang, true)} />
      </View>
    );
  };

  /** One language's answer in its own box, so Mandarin and Cantonese are never mixed in one place. */
  const section = (label: string, a11y: string, children: React.ReactNode) => (
    <View accessibilityLabel={a11y} style={[styles.section, { borderColor: t.line }]}>
      <Text style={[styles.label, { color: t.muted }]}>{label}</Text>
      {children}
    </View>
  );

  // Each word's meaning, in English order: never played or shown as a Chinese sentence (word order differs).
  const wordCards = (pieces: EnglishPiece[], lang: Language) => (
    <View style={styles.breakdown}>
      {pieces.map((p, i) => {
        const c = p.entry && lang === 'cantonese' ? cantoneseFor(p.entry) : null;
        return (
          <Tap
            key={`${p.english}-${i}`}
            accessibilityRole="button"
            disabled={!p.entry}
            onPress={() => setOpen(p.entry)}
            style={[styles.piece, { borderColor: p.suggested ? t.accent : t.line, backgroundColor: t.card }]}
          >
            <Text style={{ color: t.muted, fontSize: 12 }} numberOfLines={1}>{p.typed ? `${p.typed} → ${p.english}?` : p.english}</Text>
            {p.entry ? (
              <>
                <Text style={{ color: t.text, fontSize: 22 }}>{c ? c.text : p.entry.simplified}</Text>
                <Text style={{ color: t.muted, fontSize: 12 }}>{c ? c.jyutping : pinyinMarks(p.entry.pinyin)}</Text>
              </>
            ) : <Text style={{ color: t.muted, fontSize: 12, fontStyle: 'italic' }}>not in the dictionary</Text>}
          </Tap>
        );
      })}
    </View>
  );

  const wordByWord = (pieces: EnglishPiece[]) => (
    <View style={{ gap: 10 }}>
      <Text style={[styles.label, { color: t.muted }]}>Word meanings, in English order — not a sentence</Text>
      {section('Mandarin', 'Mandarin word meanings', wordCards(pieces, 'mandarin'))}
      {section('Cantonese', 'Cantonese word meanings', wordCards(pieces, 'cantonese'))}
      <Text style={{ color: t.muted, fontSize: 12 }}>Tap a word for more. Names and brands stay as they are.</Text>
    </View>
  );

  /** Each word of a Chinese sentence with its reading: one language's, or both when the language isn't known. */
  const breakdown = (text: string, lang?: Language, typed: string[] = []) => (
    <View style={styles.breakdown}>
      {segment(text).map((s, i) => {
        const jyutping = lang === 'mandarin' ? '' : jyutpingOf(s.entry?.traditional ?? s.word);
        const meaning = s.entry && !s.number ? cardMeaning(s.entry, typed) : null;
        return (
          <Tap
            key={`${s.word}-${i}`}
            disabled={!s.entry || s.number} // a number isn't a dictionary word to open or save
            onPress={() => setOpen(s.entry)}
            style={[styles.piece, { borderColor: t.line, backgroundColor: t.card }]}
          >
            <Text style={{ color: t.text, fontSize: 22 }}>{s.number && s.entry ? `${s.word} ${s.entry.simplified}` : s.word}</Text>
            {s.entry && lang !== 'cantonese' && <Text style={{ color: t.muted, fontSize: 12 }}>{pinyinMarks(s.entry.pinyin)}</Text>}
            {!!jyutping && <Text style={{ color: t.muted, fontSize: 12 }}>{jyutping}</Text>}
            {!!meaning && <Text style={{ color: t.text, fontSize: 12, textAlign: 'center' }}>{meaning}</Text>}
          </Tap>
        );
      })}
    </View>
  );

  /** A translation, with its label unless it sits in a section that already names the language. */
  const translation = (r: TranslateResult, label?: string) => (
    <View style={{ gap: 4 }}>
      {label && <Text style={[styles.label, { color: t.muted }]}>{label}</Text>}
      {r.ok ? <Text style={[styles.translation, { color: t.text }]}>{r.text}</Text>
        : <Text style={{ color: t.muted }}>{TRANSLATION_COPY[r.reason]}</Text>}
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Look it up' }} />
      <TextInput
        accessibilityLabel="Search"
        clearButtonMode="while-editing"
        value={query}
        onChangeText={(q) => {
          setQuery(q);
          if (!q.trim()) { request.current++; setBusy(false); setDownloads([]); setDownloadError(false); setView({ kind: 'idle' }); setOpen(null); }
        }}
        onSubmitEditing={() => run(query)}
        placeholder="Type English or Chinese, e.g. porridge"
        placeholderTextColor={t.muted}
        returnKeyType="search"
        style={[styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.card }]}
      />
      <View style={styles.photoRow}>
        <Tap accessibilityRole="button" onPress={() => fromPhoto('camera')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>📷 Take photo</Text>
        </Tap>
        <Tap accessibilityRole="button" onPress={() => fromPhoto('library')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>🖼 Choose photo</Text>
        </Tap>
      </View>
      {!dictReady && <Text style={{ color: t.muted, textAlign: 'center' }}>Loading dictionary…</Text>}
      {busy && <ActivityIndicator />}

      {open && <LookupResult entry={open} saved={isSaved(open)} onToggleSave={() => toggle(open)} />}

      {view.kind === 'words' && view.results.map((e) => (
        <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
      ))}

      {view.kind === 'sentence' && (
        <View style={{ gap: 12 }}>
          {view.fix && (
            <Tap accessibilityRole="button" accessibilityLabel={`Did you mean ${view.fix}?`} onPress={() => { setQuery(view.fix!); void run(view.fix!); }}>
              <Text style={{ color: t.muted, fontSize: 16 }}>Did you mean: <Text style={{ color: t.accent, fontWeight: '600' }}>{view.fix}</Text></Text>
            </Tap>
          )}
          {/* Only translations that worked; when the translator can't help, the word-by-word answer stands alone. */}
          {view.mandarin.ok && section('Mandarin', 'Mandarin sentence', <>
            {translation(view.mandarin)}
            {breakdown(view.mandarin.text, 'mandarin', typedWords(view.source))}
            {sayRow(view.mandarin.text, 'mandarin')}
          </>)}
          {view.cantonese.ok && section(view.cantonese.written ? 'Cantonese · written' : 'Cantonese', 'Cantonese sentence', <>
            {translation(view.cantonese)}
            {breakdown(view.cantonese.text, 'cantonese', typedWords(view.source))}
            {sayRow(view.cantonese.text, 'cantonese')}
          </>)}
          {/* Once, below both languages: the message names the language whose voice is missing. */}
          {sayError && <Text style={{ color: t.bad }}>{sayError}</Text>}
          {view.phrase && savePhrase(view.phrase)}
          {!view.mandarin.ok && wordByWord(view.pieces)}
        </View>
      )}

      {downloads.length > 0 && (
        <View style={[styles.download, { borderColor: t.accent, gap: 8 }]}>
          <Text style={{ color: t.text, lineHeight: 20 }}>
            Want it as a whole sentence? Apple’s {downloads.map((d) => d.label).join(' and ')} translation download does that: free, once, then offline.
          </Text>
          <Tap accessibilityRole="button" onPress={() => { void downloadAll(); }}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>⬇ Download (free)</Text>
          </Tap>
          {downloadError && (
            <Text style={{ color: t.bad, lineHeight: 20 }}>Couldn’t download. Connect to Wi-Fi (and turn off Airplane Mode), then try again.</Text>
          )}
        </View>
      )}

      {view.kind === 'chinese' && (
        <View style={{ gap: 12 }}>
          {breakdown(view.text)}
          {translation(view.english, 'English')}
          {!open && segment(view.text).length === 1 && lookupChinese(view.text).map((e) => (
            <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
          ))}
        </View>
      )}

      {view.kind === 'lines' && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.muted }}>Tap a line to see what it says:</Text>
          {view.lines.map((l, i) => (
            <Tap key={`${l}-${i}`} accessibilityRole="button" onPress={() => { setQuery(l); void showChinese(l); }} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 20 }}>{l}</Text>
            </Tap>
          ))}
        </View>
      )}

      {view.kind === 'message' && <Text style={{ color: t.text, textAlign: 'center' }}>{view.text}</Text>}
      {view.kind === 'camera-denied' && (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ color: t.text, textAlign: 'center' }}>Allow camera access for HoneyTalk to read text from a photo.</Text>
          <Tap accessibilityRole="button" onPress={() => Linking.openSettings()}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>Open Settings</Text>
          </Tap>
        </View>
      )}

      {view.kind === 'idle' && !open && myWords.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.h, { color: t.text }]}>My words</Text>
          {myWords.map((w) => (
            <Tap key={`${w.simplified}|${w.pinyin}`} onPress={() => { setQuery(w.simplified); void run(w.simplified); }} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 18 }}>{w.simplified}  <Text style={{ color: t.muted, fontSize: 14 }}>{pinyinMarks(w.pinyin)} · {w.jyutping} · {w.english}</Text></Text>
            </Tap>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, paddingBottom: 48 },
  input: { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 18 },
  photoRow: { flexDirection: 'row', gap: 10 },
  photo: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 12, alignItems: 'center' },
  download: { borderWidth: 1.5, borderRadius: 12, padding: 12, alignItems: 'center' },
  breakdown: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  piece: { borderWidth: 1, borderRadius: 10, padding: 8, alignItems: 'center', minWidth: 64, maxWidth: 140 },
  section: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  sayPair: { flexDirection: 'row', gap: 6 },
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  translation: { fontSize: 24 },
  line: { borderWidth: 1, borderRadius: 12, padding: 12 },
  h: { fontSize: 18, fontWeight: '700' },
});
