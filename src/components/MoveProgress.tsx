import { useState } from 'react';
import { Share, StyleSheet, Text, TextInput } from 'react-native';
import { exportProgress, importProgress } from '../state/transfer';
import { SecondaryButton } from '../ui/SecondaryButton';
import { useTheme } from '../ui/theme';

/** Settings: copy progress out of this copy of HoneyTalk, or paste another copy's in. */
export function MoveProgress() {
  const t = useTheme();
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const copy = async () => {
    setMessage(null);
    try { await Share.share({ message: await exportProgress() }); } catch { /* closed without sharing */ }
  };
  const replace = async () => {
    const ok = await importProgress(text).catch(() => false);
    setMessage(ok ? '✓ Your progress is here now.' : 'That isn’t a complete HoneyTalk copy. Copy it again and paste all of it.');
    if (ok) { setPasting(false); setText(''); }
  };

  return (
    <>
      <Text style={{ color: t.muted, lineHeight: 20 }}>
        Going between the iPhone app and the web version: share your progress in one, choose Copy, then paste it in the other.
      </Text>
      <SecondaryButton label="Share my progress" onPress={() => { void copy(); }} />
      <SecondaryButton label="Paste progress" onPress={() => { setMessage(null); setPasting((p) => !p); }} />
      {pasting && (
        <>
          <TextInput
            accessibilityLabel="Progress to paste"
            multiline
            autoCorrect={false}
            value={text}
            onChangeText={setText}
            placeholder="Paste here"
            placeholderTextColor={t.muted}
            style={[styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.bg }]}
          />
          <Text style={{ color: t.muted, lineHeight: 20 }}>This replaces the progress in this copy.</Text>
          <SecondaryButton label="Replace progress here" onPress={() => { void replace(); }} />
        </>
      )}
      {message && <Text accessibilityLiveRegion="polite" style={{ color: t.text }}>{message}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, padding: 10, height: 90, fontSize: 16 },
});
