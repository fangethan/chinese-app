import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { loadDictionary, lookupChinese, searchEnglish, segment, type DictEntry } from '../lookup/dictionary';
import { cantoneseCode, prepareTranslation, translate, type TranslateResult } from '../lookup/translate';
import { pickPhoto, readChineseLines } from '../lookup/ocr';
import { jyutpingOf } from '../lookup/cantonese';
import { LookupResult, pinyinMarks } from '../components/LookupResult';
import { loadMyWords, toggleMyWord, type MyWord } from '../state/myWords';
import { useTheme } from '../ui/theme';

const HAN = /\p{Script=Han}/u;

type View_ =
  | { kind: 'idle' }
  | { kind: 'words'; results: DictEntry[] }
  | { kind: 'sentence'; source: string; mandarin: TranslateResult; cantonese: TranslateResult & { written?: boolean }; hits: DictEntry[] }
  | { kind: 'chinese'; text: string; english: TranslateResult }
  | { kind: 'lines'; lines: string[] }
  | { kind: 'message'; text: string };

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
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);

  useEffect(() => { loadMyWords().then(setMyWords).catch(() => {}); }, []);

  const isSaved = (e: DictEntry) => myWords.some((w) => w.simplified === e.simplified && w.pinyin === e.pinyin);
  const toggle = async (e: DictEntry) => setMyWords(await toggleMyWord(asWord(e)));

  const showChinese = async (text: string) => {
    await loadDictionary();
    const hasTrad = segment(text).some((s) => s.entry && s.entry.traditional === s.word && s.entry.simplified !== s.word);
    const from = hasTrad ? 'zh-Hant' : 'zh-Hans';
    const english = await translate(text, from, 'en');
    if (!english.ok && english.reason === 'needs-download') setPending({ from, to: 'en' });
    setOpen(null);
    setView({ kind: 'chinese', text, english });
  };

  const run = async (q: string) => {
    const text = q.trim();
    if (!text) { setView({ kind: 'idle' }); return; }
    setBusy(true);
    try {
      await loadDictionary();
      if (HAN.test(text)) { await showChinese(text); return; }
      const hits = searchEnglish(text, 5);
      const wordsCount = text.split(/\s+/).length;
      if (hits.length > 0 && wordsCount <= 2) { setOpen(null); setView({ kind: 'words', results: hits }); return; }
      const mandarin = await translate(text, 'en', 'zh-Hans');
      const yue = await cantoneseCode();
      const cantonese = yue
        ? await translate(text, 'en', yue)
        : { ...(await translate(text, 'en', 'zh-Hant')), written: true };
      if (!mandarin.ok && mandarin.reason === 'needs-download') setPending({ from: 'en', to: 'zh-Hans' });
      setOpen(null);
      setView({ kind: 'sentence', source: text, mandarin, cantonese, hits });
    } finally {
      setBusy(false);
    }
  };

  const fromPhoto = async (source: 'camera' | 'library') => {
    const uri = await pickPhoto(source);
    if (!uri) return;
    setBusy(true);
    try {
      const lines = await readChineseLines(uri);
      setView(lines.length ? { kind: 'lines', lines } : { kind: 'message', text: 'No Chinese text found in that photo.' });
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    if (!pending) return;
    const ok = await prepareTranslation(pending.from, pending.to);
    if (ok) { setPending(null); void run(query); }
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
        onChangeText={(q) => { setQuery(q); if (!q.trim()) { setView({ kind: 'idle' }); setOpen(null); } }}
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
      {busy && <ActivityIndicator />}
      {pending && (
        <Pressable accessibilityRole="button" onPress={download} style={[styles.download, { borderColor: t.accent }]}>
          <Text style={{ color: t.accent, fontWeight: '700' }}>⬇ Download this language for translation (free)</Text>
        </Pressable>
      )}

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
          {!open && segment(view.text).length === 1 && lookupChinese(view.text)[0] && (
            <LookupResult entry={lookupChinese(view.text)[0]} saved={isSaved(lookupChinese(view.text)[0])} onToggleSave={() => toggle(lookupChinese(view.text)[0])} />
          )}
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
