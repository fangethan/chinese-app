import type { Language, Segment, SoundOutcome, SoundResult } from '../types';
import { base64FromUtf8 } from '../util/base64';
import { getAzureConfig } from './keys';

export const LOCALE: Record<Language, string> = { mandarin: 'zh-CN', cantonese: 'zh-HK' };
const TICKS_PER_S = 10_000_000;

type AzureWord = {
  Word: string; Offset?: number; Duration?: number;
  PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: SoundResult['errorType'] };
};

/** Map Azure's word list onto one result per reference character. */
export function parseAssessment(body: any, charCount: number): { perSyllable: SoundResult[]; timestamps?: Segment[] } {
  const words: AzureWord[] = body?.NBest?.[0]?.Words ?? [];
  const per: SoundResult[] = [];
  // Omitted/inserted words mean Azure's alignment doesn't match what was said: don't trust its timing.
  const miscue = words.some((w) => w.PronunciationAssessment?.ErrorType === 'Omission' || w.PronunciationAssessment?.ErrorType === 'Insertion');
  for (const w of words) {
    const pa = w.PronunciationAssessment ?? {};
    if (pa.ErrorType === 'Insertion') continue; // not part of the reference text
    const chars = [...w.Word];
    const timed = w.Offset !== undefined && w.Duration !== undefined;
    chars.forEach((_, i) => {
      const r: SoundResult = { accuracy: pa.AccuracyScore ?? 0, errorType: pa.ErrorType ?? 'None' };
      if (timed) {
        const each = w.Duration! / chars.length;
        r.start = (w.Offset! + each * i) / TICKS_PER_S;
        r.end = (w.Offset! + each * (i + 1)) / TICKS_PER_S;
      }
      per.push(r);
    });
  }
  while (per.length < charCount) per.push({ accuracy: 0, errorType: 'Omission' });
  per.length = charCount;
  const allTimed = !miscue && per.every((r) => r.start !== undefined && r.end !== undefined);
  return { perSyllable: per, timestamps: allTimed ? per.map((r) => ({ start: r.start!, end: r.end! })) : undefined };
}

/** Strip whitespace and punctuation (CJK and ASCII) from a recognised transcript. */
function cleanTranscript(t: string): string {
  return t.replace(/[\s\p{P}\p{S}]/gu, '');
}

/**
 * Strict sound check from a plain transcript (used when Azure can't score a language).
 * Exact characters required: a transcript that differs in length fails every character.
 */
export function transcriptOutcome(transcript: string, reference: string): SoundOutcome {
  const heard = [...cleanTranscript(transcript)];
  const want = [...reference];
  const pass: SoundResult = { accuracy: 100, errorType: 'None' };
  const miss: SoundResult = { accuracy: 0, errorType: 'Mispronunciation' };
  const perSyllable = heard.length === want.length
    ? want.map((c, i) => (heard[i] === c ? { ...pass } : { ...miss }))
    : want.map(() => ({ ...miss }));
  return { ok: true, perSyllable, heard: heard.join('') };
}

function endpoint(region: string, lang: Language): string {
  return `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${LOCALE[lang]}&format=detailed`;
}

/** Plain speech-to-text, no assessment. Returns the transcript, or a failure reason. */
async function transcribe(wav: Uint8Array, lang: Language, key: string, region: string): Promise<string | SoundOutcome> {
  let res: Response;
  try {
    res = await fetch(endpoint(region, lang), {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
        Accept: 'application/json',
      },
      body: wav as unknown as BodyInit,
    });
  } catch {
    return { ok: false, reason: 'offline' };
  }
  if (!res.ok) return { ok: false, reason: 'unsupported' };
  try {
    const body = await res.json();
    return body?.RecognitionStatus === 'Success' ? String(body.DisplayText ?? '') : '';
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export async function assessPronunciation(
  wav: Uint8Array, referenceText: string, lang: Language,
): Promise<SoundOutcome & { timestamps?: Segment[] }> {
  const config = await getAzureConfig();
  if (!config) return { ok: false, reason: 'no-key' };
  const header = base64FromUtf8(JSON.stringify({
    ReferenceText: referenceText, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive',
    EnableMiscue: true,
  }));
  let res: Response;
  try {
    res = await fetch(
      endpoint(config.region, lang),
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': config.speechKey,
          'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
          'Pronunciation-Assessment': header,
          Accept: 'application/json',
        },
        body: wav as unknown as BodyInit,
      },
    );
  } catch {
    return { ok: false, reason: 'offline' };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, reason: 'auth' };
  if (res.status === 429) return { ok: false, reason: 'quota' };
  if (res.status === 400 && lang === 'cantonese') {
    // Azure can't score this locale: fall back to a strict transcript match.
    const t = await transcribe(wav, lang, config.speechKey, config.region);
    return typeof t === 'string' ? transcriptOutcome(t, referenceText) : t;
  }
  if (!res.ok) return { ok: false, reason: 'error' };
  try {
    const parsed = parseAssessment(await res.json(), [...referenceText].length);
    return { ok: true, ...parsed };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
