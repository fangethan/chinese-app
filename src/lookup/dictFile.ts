import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';

/**
 * Reads a dictionary that ships as a file (an asset), not as code. An update then sends the dictionaries only
 * when they change, instead of the whole 13 MB with every code fix. Parsed on first use of Look it up.
 */
export async function readDictFile<T>(asset: number): Promise<T> {
  const [loaded] = await Asset.loadAsync(asset);
  if (!loaded?.localUri) throw new Error('Dictionary file not on this phone');
  return JSON.parse(await new File(loaded.localUri).text()) as T;
}
