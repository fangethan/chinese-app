import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { cardMeaning, exactEnglish, loadDictionary, lookupChinese, searchEnglish, segment, toSimplified, type DictEntry } from '../../lookup/dictionary';
import { cantoneseCode, prepareTranslations, translate, type TranslateResult } from '../../lookup/translate';
import { closeTencent, tencentTranslation, tencentReady } from '../../lookup/tencent';
import { canReadPhotos, pickPhoto, readChineseLines } from '../../lookup/ocr';
import { cantoneseFor, jyutpingInSentence, jyutpingOf } from '../../lookup/cantonese';
import { bare, findChinese, findPhrases, type Phrase } from '../../lookup/phrasebook';
import { breakDownEnglish, didYouMean, meaningWords, properCase, type EnglishPiece } from '../../lookup/englishBreakdown';
import { taught } from '../../lookup/taught';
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
  | { kind: 'sentence'; mandarin: TranslateResult; cantonese?: TranslateResult & { written: boolean }; pieces: EnglishPiece[]; phrase?: MyWord; fix: string | null; typed: string[] }
  | { kind: 'chinese'; text: string; english?: TranslateResult } // no `english`: a word, which the dictionary answers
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
  error: 'The translation didn’t work this time. Search again.',
};
const failed = (r?: TranslateResult) => !!r && !r.ok && r.reason === 'error';

/** A translation by the most accurate translator that works: Tencent's (as good at Mandarin as Apple's, far better at Cantonese), else Apple's (`from`, `to`). */
async function translated(text: string, into: Language | 'english', from: string, to: string, tencent: boolean): Promise<TranslateResult & { tencent?: boolean }> {
  if (tencent) {
    try {
      return { ok: true, text: await tencentTranslation(text, into), tencent };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      logEvent('error', { where: 'tencent', message });
      if (message === 'closed') return { ok: false, reason: 'error' }; // the page was left: it works, so search again
    }
  }
  return translate(text, from, to);
}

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
  const [m, c] = [bare(mandarin), bare(cantonese)];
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

  // Tencent's translator only holds its memory while this page is on screen.
  useFocusEffect(useCallback(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'background') void closeTencent(); });
    return () => { sub.remove(); void closeTencent(); };
  }, []));

  /** An empty page, and the number of the search that may now fill it. */
  const clear = () => {
    setBusy(false);
    setDownloads([]);
    setDownloadError(false);
    setSayError(null);
    setFound(null);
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

  /** The most accurate answer there is: the dictionary's for a word, the phrasebook's or a lesson's if they have it, else a translation. */
  const showChinese = async (text: string, id = clear(), exactWords = false) => {
    setBusy(true);
    try {
      await loadDictionary();
      if (id !== request.current) return;
      const word = bare(text);
      if (lookupChinese(word).length) { setView({ kind: 'chinese', text: word }); return; }
      const phrase = exactWords ? undefined : findChinese(text);
      if (phrase) { setFound({ exact: phrase, close: [] }); return; }
      const lesson = taught('mandarin').get(toSimplified(word)) ?? taught('cantonese').get(word);
      if (lesson) { setView({ kind: 'chinese', text, english: { ok: true, text: lesson } }); return; }
      const hasTrad = segment(text).some((x) => x.entry && !x.number && x.entry.simplified !== x.word);
      const from = hasTrad ? 'zh-Hant' : 'zh-Hans';
      const english = await translated(text, 'english', from, 'en', tencentReady());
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

  /** `exactWords`: skip the phrasebook, whose phrase wasn't what was meant. */
  const run = async (q: string, exactWords = false) => {
    const text = q.trim();
    const id = clear();
    if (!text) return;
    if (HAN.test(text)) { await showChinese(text, id, exactWords); return; }
    setBusy(true);
    try {
      await loadDictionary();
      if (id !== request.current) return;
      const phrases = exactWords ? { close: [] } : findPhrases(text);
      setFound(phrases);
      const hits = searchEnglish(text, 5);
      const wordsCount = text.split(/\s+/).length;
      // Two words, or one with a phrase for it: only if a meaning is just that. "It's spicy" isn't 加辣, "to make it spicy".
      if (hits.length > 0 && wordsCount <= 2 && (exactEnglish(text) || (wordsCount === 1 && !phrases.exact))) {
        setView({ kind: 'words', results: hits });
        return;
      }
      if (phrases.exact) return; // the whole answer
      const pieces = breakDownEnglish(text);
      // The wider spelling scan only when the breakdown already found an unknown or misspelled word.
      const fix = pieces.some((p) => !p.entry || p.suggested) ? didYouMean(text) : null;
      const sentence = { kind: 'sentence' as const, pieces, fix, typed: meaningWords(text) };
      const asked = properCase(text); // names capitalised, or the translator spells them out by sound
      const raw = await translated(asked, 'mandarin', 'en', 'zh-Hans', tencentReady());
      // Translators sometimes mix character styles (烏龙): the Mandarin box is all simplified, so its words are found.
      const mandarin = raw.ok ? { ...raw, text: toSimplified(raw.text) } : raw;
      if (id !== request.current) return;
      setView({ ...sentence, mandarin }); // the Cantonese is still on its way
      const yue = await cantoneseCode();
      const cantoTo = yue ?? 'zh-Hant';
      // Not after a failure: leaving the page stops the translator, and asking again would start it back up.
      const cantonese = failed(raw) ? raw : await translated(asked, 'cantonese', 'en', cantoTo, !!raw.tencent);
      if (id !== request.current) return;
      setDownloads([...needs(mandarin, 'en', 'zh-Hans'), ...needs(cantonese, 'en', cantoTo)]);
      const phrase = mandarin.ok && cantonese.ok ? asPhrase(text, mandarin.text, cantonese.text) : undefined;
      setView({ ...sentence, mandarin, cantonese: { ...cantonese, written: !yue && !cantonese.tencent }, phrase });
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

  // Once the translation is in, so nothing moves under a tap.
  const similar = !busy && !!found?.close.length && (
    <View style={{ gap: 8 }}>
      <Text style={[styles.label, { color: t.muted }]}>Similar phrases in the phrasebook</Text>
      {found.close.map((p) => (
        <Tap key={p.english} accessibilityRole="button" onPress={() => showPhrase(p)} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontSize: 16 }}>{p.english}</Text>
        </Tap>
      ))}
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
      {found?.exact && view.kind === 'idle' && (
        <Tap accessibilityRole="button" onPress={() => { void run(query, true); }}>
          <Text style={{ color: t.accent, fontSize: 16, fontWeight: '600' }}>Not what you meant? Look up my exact words ›</Text>
        </Tap>
      )}
      {view.kind !== 'sentence' && similar}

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
          {view.mandarin.ok && <Text style={[styles.label, { color: t.muted }]}>Computer translation · can be wrong</Text>}
          {view.mandarin.ok && section('Mandarin', 'Mandarin sentence', sentence(view.mandarin.text, 'mandarin', view.typed))}
          {view.mandarin.ok && !view.cantonese && section('Cantonese', 'Cantonese sentence', <Text style={{ color: t.muted }}>Translating…</Text>)}
          {view.cantonese?.ok && section(view.cantonese.written ? 'Cantonese · written' : 'Cantonese', 'Cantonese sentence', sentence(view.cantonese.text, 'cantonese', view.typed))}
          {(failed(view.mandarin) || failed(view.cantonese)) && <Text style={{ color: t.muted }}>{TRANSLATION_COPY.error}</Text>}
          {view.phrase && savePhrase(view.phrase)}
          {similar}
          {!view.mandarin.ok && wordByWord(view.pieces)}
        </View>
      )}
      {/* Once, below both languages: the message names the language whose voice is missing. */}
      {sayError && <Text style={{ color: t.bad }}>{sayError}</Text>}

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
          {view.english ? (
            <>
              {breakdown(view.text)}
              {translation(view.english, 'English')}
              {sayRow(view.text, 'mandarin')}
              {sayRow(view.text, 'cantonese')}
            </>
          ) : lookupChinese(view.text).map((e) => (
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
