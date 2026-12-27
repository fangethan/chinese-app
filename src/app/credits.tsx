import { Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useTheme } from '../ui/theme';

/** Settings → About & credits: licences the dictionaries require us to show. */
export default function Credits() {
  const t = useTheme();
  const p = (s: string) => <Text style={{ color: t.muted, lineHeight: 22 }}>{s}</Text>;
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Text style={[styles.h, { color: t.text }]}>HoneyTalk</Text>
      {p('Speaking practice for Mandarin and Cantonese. Free, no account; your recordings and progress stay on your phone.')}
      <Text style={[styles.h, { color: t.text }]}>Dictionaries</Text>
      {p('Look it up uses CC-CEDICT by MDBG (mdbg.net/chinese/dictionary?page=cc-cedict), modified (pointer-only entries removed, compacted), shared under CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0).')}
      {p('Spoken Cantonese words and readings: CC-Canto and the CC-CEDICT Cantonese readings by Pleco Software (cantonese.org), modified, shared under CC BY-SA 3.0 (creativecommons.org/licenses/by-sa/3.0).')}
      {p('Cantonese readings: to-jyutping (BSD-2-Clause).')}
      {Platform.OS === 'web' && <Text style={[styles.h, { color: t.text }]}>Sound checking</Text>}
      {Platform.OS === 'web' && p('SenseVoiceSmall by FunASR, Alibaba Group (github.com/modelscope/FunASR), under the FunASR Model License 1.1, run on this phone by sherpa-onnx (github.com/k2-fsa/sherpa-onnx, Apache-2.0).')}
      {Platform.OS !== 'web' && <Text style={[styles.h, { color: t.text }]}>Sentence translator</Text>}
      {Platform.OS !== 'web' && p('Hy-MT3 1.8B by Tencent (huggingface.co/tencent, Apache-2.0), run on this iPhone by llama.rn (github.com/mybigday/llama.rn, MIT) and llama.cpp (github.com/ggml-org/llama.cpp, MIT).')}
      <Text style={[styles.h, { color: t.text }]}>Everyday sentences</Text>
      {p('Sentences written and translated by people on Tatoeba (tatoeba.org), shared under CC BY 2.0 FR (creativecommons.org/licenses/by/2.0/fr), are used to check the course and to choose which word Look it up shows first.')}
      <Text style={[styles.h, { color: t.text }]}>{Platform.OS === 'web' ? 'Voices' : 'Apple'}</Text>
      {p(Platform.OS === 'web' ? 'Mandarin words and sentences are made with Kokoro-82M v1.1-zh by hexgrad (Apache-2.0). Single characters and dictionary words: Audio-CMN (github.com/hugolpz/audio-cmn), 2015, by Chen Wang, Yue Tan, Nicolas Vion and Hugo Pierre Lopez, trimmed and compressed, shared under CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0). Cantonese is made with hk-cantonese-cc0 v0.0.6 (huggingface.co/jmtl, Apache-2.0), a Hong Kong voice for Qwen3-TTS by the Qwen team (Apache-2.0).' : 'Voices, speech recognition, translation and reading text in photos use Apple’s built-in features on this iPhone.')}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10, paddingBottom: 48 },
  h: { fontSize: 18, fontWeight: '700', marginTop: 8 },
});
