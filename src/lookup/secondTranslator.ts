import { File, Paths } from 'expo-file-system';
import { initLlama, type LlamaContext } from 'llama.rn';
import { keepOutOfBackup } from '../../modules/sheng-ocr';
import type { Language } from '../types';

/** Tencent's Hy-MT3 1.8B translator (Apache-2.0), run on the phone. The address names one exact version of the file. */
const MODEL_URL = 'https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/02969629feae5b30a9c084179517a5de188f8862/Hy-MT3-1.8B-Q4_K_M.gguf';
const MODEL_BYTES = 1_348_432_160;
const model = () => new File(Paths.document, 'hy-mt3.gguf');

/** Whether it's downloaded. */
export const secondTranslatorReady = (): boolean => model().size === MODEL_BYTES;

/** Downloads it (carries on while the phone is locked). Rejects with 'no-space' when it wouldn't fit. */
export async function downloadSecondTranslator(onProgress: (percent: number) => void): Promise<void> {
  if (Paths.availableDiskSpace < MODEL_BYTES * 1.5) throw new Error('no-space');
  deleteSecondTranslator(); // a file that isn't the whole model
  await File.createDownloadTask(MODEL_URL, model(), {
    onProgress: ({ bytesWritten }) => onProgress(Math.min(99, Math.floor((bytesWritten / MODEL_BYTES) * 100))),
  }).downloadAsync();
  if (!secondTranslatorReady()) {
    deleteSecondTranslator();
    throw new Error('incomplete');
  }
  keepOutOfBackup(model().uri);
}

export function deleteSecondTranslator(): void {
  const file = model();
  if (file.exists) file.delete();
}

/** The model in memory (over 1 GB), from the first translation until closeSecondTranslator. */
let loaded: Promise<LlamaContext> | null = null;
/** It does one thing at a time. */
let queue: Promise<unknown> = Promise.resolve();

/** English into spoken Mandarin or Cantonese. */
export function secondTranslation(text: string, lang: Language): Promise<string> {
  const result = queue.then(async () => {
    // Sized for a sentence, not a document: the usual sizes take some 300 MB more, too close to an iPhone 13's limit.
    const mine = (loaded ??= initLlama({ model: model().uri, n_ctx: 512, n_batch: 64, n_ubatch: 64, n_gpu_layers: 99, use_mlock: false }));
    const context = await mine.catch((e: unknown) => { loaded = null; throw e; });
    const { text: out } = await context.completion({
      // Tencent's own wording for this model.
      messages: [{ role: 'user', content: `Translate the following text into ${lang === 'mandarin' ? 'Chinese' : 'Cantonese'}. Note that you should **only output the translated result without any additional explanation**:\n\n${text}` }],
      temperature: 0,
      n_predict: 200,
    });
    if (loaded !== mine) throw new Error('closed'); // stopped halfway
    if (!out.trim()) throw new Error('empty');
    return out.trim();
  });
  queue = result.catch(() => {});
  return result;
}

/** Frees its memory: recording and the rest of the app need it, and iOS doesn't let it run in the background. */
export async function closeSecondTranslator(): Promise<void> {
  const context = loaded;
  loaded = null;
  queue = Promise.resolve(); // whatever was waiting may never finish
  await context?.then(async (c) => { await c.stopCompletion(); await c.release(); }).catch(() => {});
}
