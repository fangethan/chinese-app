import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { cardMeaning, exactEnglish, loadDictionary, lookupChinese, searchEnglish, segment, toSimplified, type DictEntry } from '../../lookup/dictionary';
import { cantoneseCode, prepareTranslations, translate, type TranslateResult } from '../../lookup/translate';
import { closeSecondTranslator, secondTranslation, secondTranslatorReady } from '../../lookup/secondTranslator';
import { canReadPhotos, pickPhoto, readChineseLines } from '../../lookup/ocr';
import { cantoneseFor, jyutpingInSentence, jyutpingOf } from '../../lookup/cantonese';
import { findPhrases, type Phrase } from '../../lookup/phrasebook';
import { breakDownEnglish, didYouMean, meaningWords, properCase, type EnglishPiece } from '../../lookup/englishBreakdown';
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
  | { kind: 'sentence'; source: string; mandarin: TranslateResult; cantonese: TranslateResult & { written?: boolean }; pieces: EnglishPiece[]; phrase?: MyWord; fix: string | null; typed: string[] }
  | { kind: 'chinese'; text: string; english: TranslateResult }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'camera-denied' }
  | { kind: 'message'; text: string };

/** A language pair whose translation model isn't downloaded yet. */
type Download = { from: string; to: string; label: string };
const labelFor = (to: string) => (to === 'en' ? 'English' : to === 'zh-Hans' ? 'Mandarin' : 'Cantonese');

const TRANSLATION_COPY: Record<string, string> = {
  'unsupported-ios': `Sentence translation needs ${Platform.OS === 'web' ? 'the iPhone app' : 'iOS 18 or later'}. Word lookup still works.`,
  'needs-download': 'To translate sentences offline, download this language once (free, from Apple).',
  unavailable: 'Translation isn’t available for this language on this iPhone.',
  error: 'Translation didn’t work this time. The word-by-word breakdown is below.',
};

const asWord = (e: DictEntry): MyWord => ({
  simplified: e.simplified, traditional: e.traditional, pinyin: e.pinyin, jyutping: jyutpingOf(e.traditional), english: e.english[0] ?? '',
});

/** The words of a Chinese sentence, each with its Jyutping as said there. */
const wordsOf = (text: string) => {
  const words = segment(text);
  const jyutping = jyutpingInSentence(words.map((s) => s.entry?.traditional ?? s.word));
  return words.map((s, i) => ({ ...s, jyutping: jyutping[i] })).filter((s) => /[\p{L}\p{N}]/u.test(s.word));
};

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
  /** What the phrasebook has for this search. */
  const [found, setFound] = useState<ReturnType<typeof findPhrases> | null>(null);
  /** The second translator's answers, as they come. */
  const [second, setSecond] = useState<{ mandarin?: string; cantonese?: string; failed?: boolean } | null>(null);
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

  // The second translator only holds its memory while this page is on screen.
  useFocusEffect(useCallback(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'background') void closeSecondTranslator(); });
    return () => { sub.remove(); void closeSecondTranslator(); };
  }, []));

  /** An empty page, and the number of the search that may now fill it. */
  const clear = () => {
    setBusy(false);
    setDownloads([]);
    setDownloadError(false);
    setSayError(null);
    setFound(null);
    setSecond(null);
    setOpen(null);
    setView({ kind: 'idle' });
    return ++request.current;
  };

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

  const showChinese = async (text: string, id = clear()) => {
    setBusy(true);
    try {
      await loadDictionary();
      const hasTrad = segment(text).some((x) => x.entry && x.entry.traditional === x.word && x.entry.simplified !== x.word);
      const from = hasTrad ? 'zh-Hant' : 'zh-Hans';
      const english = await translate(text, from, 'en');
      if (id !== request.current) return;
      setDownloads(needs(english, from, 'en'));
      setView({ kind: 'chinese', text, english });
    } catch (e) {
      logEvent('error', { where: 'lookup', message: e instanceof Error ? e.message : String(e) });
      if (id === request.current) setView({ kind: 'message', text: 'Something went wrong. Try again.' });
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  const translateAgain = async (text: string, id: number) => {
    setSecond({});
    try {
      const mandarin = toSimplified(await secondTranslation(text, 'mandarin'));
      if (id !== request.current) return;
      setSecond({ mandarin });
      const cantonese = await secondTranslation(text, 'cantonese');
      if (id === request.current) setSecond({ mandarin, cantonese });
    } catch (e) {
      logEvent('error', { where: 'second-translator', message: e instanceof Error ? e.message : String(e) });
      if (id === request.current) setSecond((s) => ({ ...s, failed: true }));
    }
  };

  const run = async (q: string) => {
    const text = q.trim();
    const id = clear();
    if (!text) return;
    if (HAN.test(text)) { await showChinese(text, id); return; }
    setBusy(true);
    try {
      await loadDictionary();
      if (id !== request.current) return;
      // Shown at once: a phrase doesn't wait for the translator.
      const phrases = findPhrases(text);
      setFound(phrases);
      const hits = searchEnglish(text, 5);
      const wordsCount = text.split(/\s+/).length;
      // With a phrase for it, only words that mean just that: "chicken rice" isn't "chicken in rice wine".
      if (hits.length > 0 && wordsCount <= 2 && (!phrases.exact || exactEnglish(text))) {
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
      const phrase = mandarin.ok && cantonese.ok ? asPhrase(text, mandarin.text, cantonese.text) : undefined;
      const pieces = breakDownEnglish(text);
      // The wider spelling scan only when the breakdown already found an unknown or misspelled word.
      const fix = pieces.some((p) => !p.entry || p.suggested) ? didYouMean(text) : null;
      setView({ kind: 'sentence', source: text, mandarin, cantonese, pieces, phrase, fix, typed: meaningWords(text) });
      if (secondTranslatorReady()) void translateAgain(asked, id);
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
    const id = clear();
    setBusy(true);
    try {
      const lines = await readChineseLines(uri);
      if (id !== request.current) return;
      setView(lines.length ? { kind: 'lines', lines } : { kind: 'message', text: 'No Chinese text found in that photo.' });
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  /** A similar phrase, picked. */
  const showPhrase = (p: Phrase) => {
    clear();
    setQuery(p.english);
    setFound({ exact: p, close: [] });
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
                <Text style={{ color: t.muted, fontSize: 12 }}>{c ? c.jyutping : pinyinMarks(p.entry)}</Text>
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
      {wordsOf(text).map((s, i) => {
        const jyutping = lang === 'mandarin' ? '' : s.jyutping;
        const meaning = s.entry && !s.number ? cardMeaning(s.entry, typed, lang) : null;
        return (
          <Tap
            key={`${s.word}-${i}`}
            disabled={!s.entry || s.number} // a number isn't a dictionary word to open or save
            onPress={() => setOpen(s.entry)}
            style={[styles.piece, { borderColor: t.line, backgroundColor: t.card }]}
          >
            <Text style={{ color: t.text, fontSize: 22 }}>{s.number && s.entry ? `${s.word} ${s.entry.simplified}` : s.word}</Text>
            {s.entry && lang !== 'cantonese' && <Text style={{ color: t.muted, fontSize: 12 }}>{pinyinMarks(s.entry)}</Text>}
            {!!jyutping && <Text style={{ color: t.muted, fontSize: 12 }}>{jyutping}</Text>}
            {!!meaning && <Text style={{ color: t.text, fontSize: 12, textAlign: 'center' }}>{meaning}</Text>}
          </Tap>
        );
      })}
    </View>
  );

  const translation = (r: TranslateResult, label: string) => (
    <View style={{ gap: 4 }}>
      <Text style={[styles.label, { color: t.muted }]}>{label}</Text>
      {r.ok ? <Text style={[styles.translation, { color: t.text }]}>{r.text}</Text>
        : <Text style={{ color: t.muted }}>{TRANSLATION_COPY[r.reason]}</Text>}
    </View>
  );

  /** A whole Chinese sentence in one language: the text, each word with its reading, and ▶. */
  const sentence = (text: string, lang: Language, typed?: string[]) => (
    <>
      <Text style={[styles.translation, { color: t.text }]}>{text}</Text>
      {breakdown(text, lang, typed)}
      {sayRow(text, lang)}
    </>
  );

  const phraseCard = (p: Phrase) => {
    const saved = asPhrase(p.english, p.mandarin, p.cantonese);
    const asked = meaningWords(p.english);
    return (
      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={[styles.label, { color: t.muted }]}>From the phrasebook</Text>
          <Text style={[styles.h, { color: t.text }]}>{p.english}</Text>
        </View>
        {section('Mandarin', 'Mandarin phrase', <>
          {sentence(p.mandarin, 'mandarin', asked)}
          {p.taiwan && <Text style={{ color: t.muted }}>To show someone in Taiwan: <Text style={{ color: t.text, fontSize: 20 }}>{p.taiwan}</Text></Text>}
        </>)}
        {section('Cantonese', 'Cantonese phrase', sentence(p.cantonese, 'cantonese', asked))}
        {saved && savePhrase(saved)}
      </View>
    );
  };

  const secondPhrase = view.kind === 'sentence' && second?.mandarin && second.cantonese && asPhrase(view.source, second.mandarin, second.cantonese);

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Look it up' }} />
      <TextInput
        accessibilityLabel="Search"
        clearButtonMode="while-editing"
        value={query}
        onChangeText={(q) => {
          setQuery(q);
          if (!q.trim()) clear();
        }}
        onSubmitEditing={(e) => {
          // What's in the box now: autocorrect can change the last word in the same instant.
          const { text } = e.nativeEvent;
          setQuery(text);
          return run(text);
        }}
        placeholder="Type English or Chinese, e.g. porridge"
        placeholderTextColor={t.muted}
        returnKeyType="search"
        style={[styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.card }]}
      />
      {canReadPhotos && <View style={styles.photoRow}>
        <Tap accessibilityRole="button" onPress={() => fromPhoto('camera')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>📷 Take photo</Text>
        </Tap>
        <Tap accessibilityRole="button" onPress={() => fromPhoto('library')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>🖼 Choose photo</Text>
        </Tap>
      </View>}
      {!dictReady && <Text style={{ color: t.muted, textAlign: 'center' }}>Loading dictionary…</Text>}
      {busy && <ActivityIndicator />}

      {found?.exact && phraseCard(found.exact)}
      {!!found?.close.length && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { color: t.muted }]}>Similar phrases</Text>
          {found.close.map((p) => (
            <Tap key={p.english} accessibilityRole="button" onPress={() => showPhrase(p)} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 16 }}>{p.english}</Text>
            </Tap>
          ))}
        </View>
      )}

      {open && <LookupResult entry={open} saved={isSaved(open)} onToggleSave={() => toggle(open)} />}

      {view.kind === 'words' && view.results.map((e) => (
        <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
      ))}

      {view.kind === 'sentence' && (
        <View style={{ gap: 12 }}>
          {view.fix && !found?.exact && (
            <Tap accessibilityRole="button" accessibilityLabel={`Did you mean ${view.fix}?`} onPress={() => { setQuery(view.fix!); void run(view.fix!); }}>
              <Text style={{ color: t.muted, fontSize: 16 }}>Did you mean: <Text style={{ color: t.accent, fontWeight: '600' }}>{view.fix}</Text></Text>
            </Tap>
          )}
          {(found?.exact || second) && view.mandarin.ok && <Text style={[styles.label, { color: t.muted }]}>Apple’s translation</Text>}
          {/* Only translations that worked; when the translator can't help, the word-by-word answer stands alone. */}
          {view.mandarin.ok && section('Mandarin', 'Mandarin sentence', sentence(view.mandarin.text, 'mandarin', view.typed))}
          {view.cantonese.ok && section(view.cantonese.written ? 'Cantonese · written' : 'Cantonese', 'Cantonese sentence', sentence(view.cantonese.text, 'cantonese', view.typed))}
          {view.phrase && savePhrase(view.phrase)}
          {second && (
            <>
              <Text style={[styles.label, { color: t.muted }]}>Tencent’s translation</Text>
              {second.mandarin && section('Mandarin', 'Tencent’s Mandarin', sentence(second.mandarin, 'mandarin', view.typed))}
              {second.cantonese && section('Cantonese', 'Tencent’s Cantonese', sentence(second.cantonese, 'cantonese', view.typed))}
              {!second.cantonese && <Text style={{ color: t.muted }}>{second.failed ? 'It didn’t work this time. Search again.' : 'Translating…'}</Text>}
              {secondPhrase && savePhrase(secondPhrase)}
            </>
          )}
          {!view.mandarin.ok && !found?.exact && wordByWord(view.pieces)}
        </View>
      )}
      {/* Once, below both languages: the message names the language whose voice is missing. */}
      {sayError && <Text style={{ color: t.bad }}>{sayError}</Text>}

      {downloads.length > 0 && !found?.exact && (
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
          {segment(view.text).length > 1 ? (
            <>
              {sayRow(view.text, 'mandarin')}
              {sayRow(view.text, 'cantonese')}
            </>
          ) : !open && lookupChinese(view.text).map((e) => (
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

      {view.kind === 'idle' && !busy && !open && !found && myWords.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.h, { color: t.text }]}>My words</Text>
          {myWords.map((w) => (
            <Tap key={`${w.simplified}|${w.pinyin}`} onPress={() => { setQuery(w.simplified); void run(w.simplified); }} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 18 }}>{w.simplified}  <Text style={{ color: t.muted, fontSize: 14 }}>{pinyinMarks(w)} · {w.jyutping} · {w.english}</Text></Text>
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
