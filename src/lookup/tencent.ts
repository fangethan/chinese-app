import { File, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { keepOutOfBackup } from '../../modules/sheng-ocr';

/** Tencent's Hy-MT3 1.8B translator (Apache-2.0), run on the phone. The address names one exact version of the file. */
const MODEL_URL = 'https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/02969629feae5b30a9c084179517a5de188f8862/Hy-MT3-1.8B-Q4_K_M.gguf';
const MODEL_BYTES = 1_348_432_160;
const model = () => new File(Paths.document, 'hy-mt3.gguf');

/** Whether it's downloaded. */
export const tencentReady = (): boolean => model().size === MODEL_BYTES;

/** Downloads it (carries on while the phone is locked). Rejects with 'no-space' when it wouldn't fit. */
export async function downloadTencent(onProgress: (percent: number) => void): Promise<void> {
  if (Paths.availableDiskSpace < MODEL_BYTES * 1.5) throw new Error('no-space');
  deleteTencent(); // a file that isn't the whole model
  await File.createDownloadTask(MODEL_URL, model(), {
    onProgress: ({ bytesWritten }) => onProgress(Math.min(99, Math.floor((bytesWritten / MODEL_BYTES) * 100))),
  }).downloadAsync();
  if (!tencentReady()) {
    deleteTencent();
    throw new Error('incomplete');
  }
  keepOutOfBackup(model().uri);
}

export function deleteTencent(): void {
  const file = model();
  if (file.exists) file.delete();
}

/** The model in memory (over 1 GB), from the first translation until closeTencent. */
let loaded: Promise<LlamaContext> | null = null;
/** It does one thing at a time. */
let queue: Promise<unknown> = Promise.resolve();

/** What each language is called in Tencent's own wording for this model. */
const INTO = { mandarin: 'Chinese', cantonese: 'Cantonese', english: 'English' };

/** Into spoken Mandarin or Cantonese, or into English. */
export function tencentTranslation(text: string, into: keyof typeof INTO): Promise<string> {
  const result = queue.then(async () => {
    // Working space for a sentence, not a document.
    const mine = (loaded ??= initLlama({ model: model().uri, n_ctx: 512, n_batch: 64, n_ubatch: 64, n_gpu_layers: 99, use_mlock: false }));
    const context = await mine.catch((e: unknown) => { loaded = null; throw e; });
    const { text: out, truncated, stopped_limit } = await context.completion({
      messages: [{ role: 'user', content: `Translate the following text into ${INTO[into]}. Note that you should **only output the translated result without any additional explanation**:\n\n${text}` }],
      temperature: 0,
      n_predict: 200,
    });
    if (loaded !== mine) throw new Error('closed'); // stopped halfway
    if (truncated || stopped_limit) throw new Error('too long'); // the end is missing
    if (!out.trim()) throw new Error('empty');
    return out.trim();
  });
  queue = result.catch(() => {});
  return result;
}

/** Frees its memory: recording and the rest of the app need it, and iOS doesn't let it run in the background. */
export async function closeTencent(): Promise<void> {
  const context = loaded;
  loaded = null;
  queue = Promise.resolve(); // whatever was waiting may never finish
  await context?.then(async (c) => { await c.stopCompletion(); await c.release(); }).catch(() => {});
}
