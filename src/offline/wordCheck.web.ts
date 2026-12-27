import { DOWNLOAD_MB, MODEL, MODEL_FILES } from '../speech/wordCheckModel';
import { webFile } from '../web/files';

const urls = MODEL_FILES.map((f) => webFile(`sensevoice/${f}`));

/**
 * Whether the word check is on this phone (the same one hears both languages). Its files are saved in order, so the
 * last one is there only when all are; Safari reads all of every file it looks up, and together they are 240 MB.
 */
export async function wordCheckOffline(): Promise<boolean> {
  const cache = await caches.open(MODEL.cache);
  return !!(await cache.match(urls[urls.length - 1]));
}

/** Saves the word check on the phone. Files already saved are kept, so trying again carries on. */
export async function downloadWordCheck(onProgress: (percent: number) => void): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false); // ask the browser not to clear it when space is low
  const cache = await caches.open(MODEL.cache);
  let bytes = 0;
  const count = (n: number) => { bytes += n; onProgress(Math.min(99, Math.round(bytes / DOWNLOAD_MB / 1e4))); };
  for (const url of urls) {
    const saved = await cache.match(url);
    if (saved) { if (url.includes(MODEL.data)) count(MODEL.partSize); continue; }
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
    // Saved as it arrives: the whole file is never held in memory.
    const counted = res.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, c) { count(chunk.length); c.enqueue(chunk); },
    }));
    await cache.put(url, new Response(counted, { headers: { 'content-type': res.headers.get('content-type') ?? '' } }));
  }
}
