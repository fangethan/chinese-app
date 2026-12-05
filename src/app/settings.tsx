import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import { getAzureConfig, saveAzureConfig } from '../azure/keys';
import { synthesize, TtsUnavailable } from '../azure/tts';
import { modelSsml } from '../feedback/correction';
import { playUri } from '../audio/play';
import { useTheme } from '../ui/theme';

export default function Settings() {
  const t = useTheme();
  const [key, setKey] = useState('');
  const [region, setRegion] = useState('eastasia');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    getAzureConfig().then((c) => { if (c) { setKey(c.speechKey); setRegion(c.region); } });
  }, []);

  const test = async () => {
    setStatus('Saving and testing…');
    await saveAzureConfig({ speechKey: key, region });
    try {
      // trailing comment makes the SSML unique, so a cached file can't fake a pass
      playUri(await synthesize(`${modelSsml('mandarin', '你好')}<!-- ${Date.now()} -->`));
      setStatus('Connected ✓ — you should hear 你好.');
    } catch (e) {
      const r = e instanceof TtsUnavailable ? e.reason : 'error';
      setStatus(
        r === 'http-401' || r === 'http-403' ? 'Key rejected — check the key and region.'
          : r === 'offline' ? 'No internet connection.'
          : r === 'http-429' ? 'Monthly free limit reached.'
          : `Failed (${r}).`,
      );
    }
  };

  const input = [styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.card }];
  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={styles.page}>
      <Text style={[styles.h, { color: t.text }]}>Azure Speech (free F0)</Text>
      <Text style={{ color: t.muted }}>Used for sound scoring and native voices. Tone checking works without it.</Text>
      <Text style={{ color: t.text }}>Key</Text>
      <TextInput style={input} value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Paste KEY 1" placeholderTextColor={t.muted} />
      <Text style={{ color: t.text }}>Region</Text>
      <TextInput style={input} value={region} onChangeText={setRegion} autoCapitalize="none" autoCorrect={false} placeholder="eastasia" placeholderTextColor={t.muted} />
      <Pressable onPress={test} style={[styles.btn, { backgroundColor: t.accent }]}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>Save & test connection</Text>
      </Pressable>
      {status && <Text style={{ color: t.text }}>{status}</Text>}

      <View style={{ height: 16 }} />
      <Text style={[styles.h, { color: t.text }]}>Your voice</Text>
      <Link href="/calibrate?lang=mandarin" style={{ color: t.accent, fontSize: 16 }}>Calibrate for Mandarin</Link>
      <Link href="/calibrate?lang=cantonese" style={{ color: t.accent, fontSize: 16 }}>Calibrate for Cantonese</Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 10 },
  h: { fontSize: 20, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16 },
  btn: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 6 },
});
