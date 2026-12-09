import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { loadDictionary, lookupChinese, searchEnglish, segment, type DictEntry } from '../../lookup/dictionary';
import { cantoneseCode, prepareTranslation, translate, type TranslateResult } from '../../lookup/translate';
import { pickPhoto, readChineseLines } from '../../lookup/ocr';
import { jyutpingOf } from '../../lookup/cantonese';
import { LookupResult, pinyinMarks } from '../../components/LookupResult';
import { loadMyWords, toggleMyWord, type MyWord } from '../../state/myWords';
import { useTheme } from '../../ui/theme';
import { logEvent } from '../../diagnostics/log';

const HAN = /\p{Script=Han}/u;

type View_ =
  | { kind: 'idle' }
  | { kind: 'words'; results: DictEntry[] }
  | { kind: 'sentence'; source: string; mandarin: TranslateResult; cantonese: TranslateResult & { written?: boolean }; hits: DictEntry[] }
  | { kind: 'chinese'; text: string; english: TranslateResult }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'camera-denied' }
  | { kind: 'message'; text: string };

/** A language pair whose translation model isn't downloaded yet. */
type Download = { from: string; to: string; label: string };
const labelFor = (to: string) => (to === 'en' ? 'English' : to === 'zh-Hans' ? 'Mandarin' : 'Cantonese');

const TRANSLATION_COPY: Record<string, string> = {
  'unsupported-ios': 'Sentence translation needs iOS 18 or later. Word lookup still works.',
  'needs-download': 'To translate sentences offline, download this language once (free, from Apple).',
  unavailable: 'Translation isn’t available for this language on this iPhone.',
  error: 'Translation didn’t work this time. The word-by-word breakdown is below.',
};

const asWord = (e: DictEntry): MyWord => ({
  simplified: e.simplified, traditional: e.traditional, pinyin: e.pinyin, jyutping: jyutpingOf(e.traditional), english: e.english[0] ?? '',
});

/** Look it up (design §7h): English or Chinese in, or a photo of Chinese text; pronunciation in both languages. */
export default function Lookup() {
  const t = useTheme();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View_>({ kind: 'idle' });
  const [open, setOpen] = useState<DictEntry | null>(null);
  const [myWords, setMyWords] = useState<MyWord[]>([]);
  const [downloads, setDownloads] = useState<Download[]>([]);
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

  const isSaved = (e: DictEntry) => myWords.some((w) => w.simplified === e.simplified && w.pinyin === e.pinyin);
  const toggle = async (e: DictEntry) => setMyWords(await toggleMyWord(asWord(e)));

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
      const mandarin = await translate(text, 'en', 'zh-Hans');
      const yue = await cantoneseCode();
      const cantoTo = yue ?? 'zh-Hant';
      const cantonese = { ...(await translate(text, 'en', cantoTo)), written: !yue };
      if (id !== request.current) return;
      setDownloads([...needs(mandarin, 'en', 'zh-Hans'), ...needs(cantonese, 'en', cantoTo)]);
      setOpen(null);
      setView({ kind: 'sentence', source: text, mandarin, cantonese, hits });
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

  const download = async (d: Download) => {
    setBusy(true);
    const ok = await prepareTranslation(d.from, d.to);
    setBusy(false);
    if (ok) void run(query);
    else setView({ kind: 'message', text: `The ${d.label} download didn’t finish. Try again when you’re online.` });
  };

  const breakdown = (text: string) => (
    <View style={styles.breakdown}>
      {segment(text).map((s, i) => (
        <Pressable
          key={`${s.word}-${i}`}
          disabled={!s.entry}
          onPress={() => setOpen(s.entry)}
          style={[styles.piece, { borderColor: t.line, backgroundColor: t.card }]}
        >
          <Text style={{ color: t.text, fontSize: 22 }}>{s.word}</Text>
          {s.entry && <Text style={{ color: t.muted, fontSize: 12 }}>{pinyinMarks(s.entry.pinyin)}</Text>}
          {s.entry && <Text style={{ color: t.muted, fontSize: 12 }}>{jyutpingOf(s.entry.traditional)}</Text>}
          {s.entry && <Text style={{ color: t.text, fontSize: 12 }} numberOfLines={1}>{s.entry.english[0]}</Text>}
        </Pressable>
      ))}
    </View>
  );

  const translation = (label: string, r: TranslateResult & { written?: boolean }) => (
    <View style={{ gap: 4 }}>
      <Text style={[styles.label, { color: t.muted }]}>{label}{r.written ? ' · written' : ''}</Text>
      {r.ok ? <Text style={[styles.translation, { color: t.text }]}>{r.text}</Text>
        : <Text style={{ color: t.muted }}>{TRANSLATION_COPY[r.reason]}</Text>}
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Look it up' }} />
      <TextInput
        accessibilityLabel="Search"
        value={query}
        onChangeText={(q) => {
          setQuery(q);
          if (!q.trim()) { request.current++; setBusy(false); setDownloads([]); setView({ kind: 'idle' }); setOpen(null); }
        }}
        onSubmitEditing={() => run(query)}
        placeholder="Type English or Chinese, e.g. porridge"
        placeholderTextColor={t.muted}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.card }]}
      />
      <View style={styles.photoRow}>
        <Pressable accessibilityRole="button" onPress={() => fromPhoto('camera')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>📷 Take photo</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => fromPhoto('library')} style={[styles.photo, { borderColor: t.line, backgroundColor: t.card }]}>
          <Text style={{ color: t.text, fontWeight: '600' }}>🖼 Choose photo</Text>
        </Pressable>
      </View>
      {!dictReady && <Text style={{ color: t.muted, textAlign: 'center' }}>Loading dictionary…</Text>}
      {busy && <ActivityIndicator />}
      {downloads.map((d) => (
        <Pressable key={`${d.from}>${d.to}`} accessibilityRole="button" onPress={() => download(d)} style={[styles.download, { borderColor: t.accent }]}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>⬇ Download {d.label} for translation (free, once)</Text>
        </Pressable>
      ))}

      {open && <LookupResult entry={open} saved={isSaved(open)} onToggleSave={() => toggle(open)} />}

      {view.kind === 'words' && view.results.map((e) => (
        <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
      ))}

      {view.kind === 'sentence' && (
        <View style={{ gap: 12 }}>
          {translation('Mandarin', view.mandarin)}
          {view.mandarin.ok && breakdown(view.mandarin.text)}
          {translation('Cantonese', view.cantonese)}
          {!view.mandarin.ok && view.hits.map((e) => (
            <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
          ))}
        </View>
      )}

      {view.kind === 'chinese' && (
        <View style={{ gap: 12 }}>
          {breakdown(view.text)}
          {translation('English', view.english)}
          {!open && segment(view.text).length === 1 && lookupChinese(view.text).map((e) => (
            <LookupResult key={`${e.simplified}|${e.pinyin}`} entry={e} saved={isSaved(e)} onToggleSave={() => toggle(e)} />
          ))}
        </View>
      )}

      {view.kind === 'lines' && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.muted }}>Tap a line to see what it says:</Text>
          {view.lines.map((l, i) => (
            <Pressable key={`${l}-${i}`} accessibilityRole="button" onPress={() => { setQuery(l); void showChinese(l); }} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 20 }}>{l}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {view.kind === 'message' && <Text style={{ color: t.text, textAlign: 'center' }}>{view.text}</Text>}
      {view.kind === 'camera-denied' && (
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Text style={{ color: t.text, textAlign: 'center' }}>Allow camera access for Sheng to read text from a photo.</Text>
          <Pressable accessibilityRole="button" onPress={() => Linking.openSettings()}>
            <Text style={{ color: t.accent, fontWeight: '700' }}>Open Settings</Text>
          </Pressable>
        </View>
      )}

      {view.kind === 'idle' && !open && myWords.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={[styles.h, { color: t.text }]}>My words</Text>
          {myWords.map((w) => (
            <Pressable key={`${w.simplified}|${w.pinyin}`} onPress={() => { setQuery(w.simplified); void run(w.simplified); }} style={[styles.line, { borderColor: t.line, backgroundColor: t.card }]}>
              <Text style={{ color: t.text, fontSize: 18 }}>{w.simplified}  <Text style={{ color: t.muted, fontSize: 14 }}>{pinyinMarks(w.pinyin)} · {w.jyutping} · {w.english}</Text></Text>
            </Pressable>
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
  label: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  translation: { fontSize: 24 },
  line: { borderWidth: 1, borderRadius: 12, padding: 12 },
  h: { fontSize: 18, fontWeight: '700' },
});
