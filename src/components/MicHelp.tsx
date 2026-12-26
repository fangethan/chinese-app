import { Linking, Platform, Text } from 'react-native';
import { SecondaryButton } from '../ui/SecondaryButton';
import { useTheme } from '../ui/theme';

/** Shown when the microphone isn't allowed: what to do about it. */
export function MicHelp() {
  const t = useTheme();
  const web = Platform.OS === 'web'; // a web page can't open Settings, but asks again when reopened
  return (
    <>
      <Text style={{ color: t.text, textAlign: 'center' }}>
        HoneyTalk needs the microphone to hear you.{web && ' Close HoneyTalk, open it again and tap Allow.'}
      </Text>
      {!web && <SecondaryButton label="Open Settings" onPress={() => Linking.openSettings()} />}
    </>
  );
}
