import { Asset } from 'expo-asset';

/** Same as dictFile.ts: the service worker (public/sw.js) keeps the file, so it opens offline too. */
export async function readDictFile<T>(asset: number): Promise<T> {
  const res = await fetch(Asset.fromModule(asset).uri);
  if (!res.ok) throw new Error('Dictionary file not on this phone');
  return (await res.json()) as T;
}
