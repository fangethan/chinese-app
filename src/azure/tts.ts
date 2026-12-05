import { Directory, File, Paths } from 'expo-file-system';
import { hashString } from '../util/base64';
import { getAzureConfig } from './keys';

export class TtsUnavailable extends Error {
  constructor(public reason: string) { super(`TTS unavailable: ${reason}`); }
}

/** Synthesize SSML to an mp3 in the cache; returns its file URI. Cached by SSML text. */
export async function synthesize(ssml: string): Promise<string> {
  const dir = new Directory(Paths.cache, 'tts');
  const file = new File(dir, `${hashString(ssml)}.mp3`);
  if (file.exists) return file.uri;
  const config = await getAzureConfig();
  if (!config) throw new TtsUnavailable('no-config');
  let res: Response;
  try {
    res = await fetch(`https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': config.speechKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'sheng',
      },
      body: ssml,
    });
  } catch {
    throw new TtsUnavailable('offline');
  }
  if (!res.ok) throw new TtsUnavailable(`http-${res.status}`);
  // write to a temp file and move into place, so a failed write never leaves a broken cache entry
  const temp = new File(dir, `${hashString(ssml)}.part`);
  try {
    dir.create({ intermediates: true, idempotent: true });
    await temp.write(new Uint8Array(await res.arrayBuffer()));
    await temp.move(file);
  } catch {
    try { temp.delete(); } catch { /* already gone */ }
    throw new TtsUnavailable('write-failed');
  }
  return file.uri;
}
