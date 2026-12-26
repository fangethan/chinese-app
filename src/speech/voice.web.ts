import type { Language, Tone } from '../types';
import { VoiceUnavailable, type SpokenPart } from './voiceShared';
import { playUriToEnd, stopPlayback } from '../audio/play.web';
import { setPlaybackMode } from '../audio/session.web';
import { readAsset, readDictFile } from '../lookup/dictFile.web';
import { applyMandarinSandhi } from '../tones/sandhi';
import enIndex from '../../assets/voice/en.dict';
import enSound from '../../assets/voice/en.voice';
import mandarinIndex from '../../assets/voice/mandarin.dict';
import mandarinSound from '../../assets/voice/mandarin.voice';

export * from './voiceShared';

/**
 * The web version's voice: recorded clips, joined into one sound and played like any recording.
 * The browser's own voice is not used: on an iPhone it can stay silent without reporting an error.
 */
type Lang = 'en' | 'mandarin'; // Cantonese has no clips yet
/** Where each clip sits in the language's sound file, in bytes. */
type Clips = { index: Record<string, [start: number, end: number]>; longest: number; sound: Blob };

const FILES: Record<Lang, [index: number, sound: number]> = {
  en: [enIndex, enSound], mandarin: [mandarinIndex, mandarinSound],
};
const SLOW = 0.6;
/** Long enough for a whole story. */
const MAX_MS = 5 * 60_000;
/** Every language has a clip of silence for this. */
const PAUSE = '。';

const loaded: Partial<Record<Lang, Promise<Clips>>> = {};
function clips(lang: Lang): Promise<Clips> {
  return (loaded[lang] ??= (async () => {
    const [index, sound] = await Promise.all([
      readDictFile<Clips['index']>(FILES[lang][0]),
      readAsset(FILES[lang][1]).then((r) => r.blob()),
    ]);
    return { index, sound, longest: Math.max(...Object.keys(index).map((k) => k.length)) };
  })().catch((e) => { delete loaded[lang]; throw e; }));
}

/** The syllables of `roman` as they're said (水饺, shui3 jiao3 → shui2 jiao3); none if they don't line up with the text. */
function syllables({ text, roman }: SpokenPart): string[] {
  const read = (roman?.toLowerCase().split(' ') ?? []).map((s, i) => ({ char: text[i], base: s.slice(0, -1), tone: Number(s.at(-1)) as Tone }));
  return read.length === text.length ? applyMandarinSandhi(read).map((s) => s.base + s.tone) : [];
}

/** The text as clips, longest first: a whole phrase if there is one, down to single characters, read as in `roman`. */
function cut(part: SpokenPart, { index, sound, longest }: Clips): Blob[] {
  const { text } = part;
  const read = syllables(part);
  const out: Blob[] = [];
  for (let at = 0, size; at < text.length; at += size) {
    size = Math.min(longest, text.length - at);
    while (size > 1 && !index[text.slice(at, at + size)]) size--;
    const clip = (size === 1 && index[read[at]]) || index[text.slice(at, at + size)] || (/[\p{P}\p{S}\s]/u.test(text[at]) && index[PAUSE]);
    if (!clip) throw new Error(`No clip for ${text[at]}`);
    out.push(sound.slice(...clip));
  }
  return out;
}

/** Bumped by stopSpeaking() and by each new message, so one still loading never plays over it. */
let generation = 0;

export async function speakParts(parts: SpokenPart[]): Promise<void> {
  const gen = ++generation;
  const sounds = await Promise.all(parts.map(async (part, i) => {
    if (part.lang === 'cantonese') throw new VoiceUnavailable(part.lang);
    const from = await clips(part.lang);
    return [...(i ? cut({ text: PAUSE, lang: part.lang }, from) : []), ...cut(part, from)];
  }));
  if (gen !== generation) return;
  await setPlaybackMode();
  const uri = URL.createObjectURL(new Blob(sounds.flat(), { type: 'audio/mpeg' }));
  try {
    await playUriToEnd(uri, { maxMs: MAX_MS, rate: parts[0]?.slow ? SLOW : 1 });
  } finally {
    URL.revokeObjectURL(uri);
  }
}

export function speakModel(text: string, lang: Language, opts: Pick<SpokenPart, 'slow' | 'roman'> = {}): Promise<void> {
  return speakParts([{ text, lang, ...opts }]);
}

export function stopSpeaking(): void {
  generation++;
  stopPlayback();
}

/** For Settings: the clips are part of the app. */
export async function installedVoices(): Promise<Record<Language, { name: string } | null>> {
  return { mandarin: { name: 'built in' }, cantonese: null };
}
