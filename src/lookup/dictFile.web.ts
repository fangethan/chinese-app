import { Asset } from 'expo-asset';

/** Same as dictFile.ts: the service worker (public/sw.js) keeps the file, so it opens offline too. */
export async function readDictFile<T>(asset: number): Promise<T> {
  return (await (await readAsset(asset)).json()) as T;
}

/** A file that ships with the app (a dictionary or the voice). */
export async function readAsset(asset: number): Promise<Response> {
  const res = await fetch(Asset.fromModule(asset).uri);
  if (!res.ok) throw new Error('File not on this phone');
  return res;
}
