import { Directory, File, Paths } from 'expo-file-system';
import type { SpeakerProfile } from '../types';

/** One saved recording for the strictness test (see README → Strictness test). */
export interface StrictnessEntry {
  file: string; itemId: string; expect: 'pass' | 'fail'; note: string;
  /** The calibration the app scored with, so the test scores exactly the same way. */
  profile?: SpeakerProfile;
}

/**
 * Dev-only: keep a recording so the strictness test can replay it.
 * Saved under the app's documents/strictness/ and pulled to strictness-fixtures/ (gitignored).
 */
export async function saveStrictnessSample(
  recordingUri: string, itemId: string, expect: 'pass' | 'fail', note: string,
  profile: SpeakerProfile | null = null,
): Promise<void> {
  const dir = new Directory(Paths.document, 'strictness');
  dir.create({ idempotent: true, intermediates: true });
  const file = `${itemId}-${expect}-${Date.now()}.wav`;
  await new File(recordingUri).copy(new File(dir, file));
  const manifest = new File(dir, 'manifest.json');
  const entries: StrictnessEntry[] = manifest.exists ? JSON.parse(await manifest.text()) : [];
  entries.push(profile ? { file, itemId, expect, note, profile } : { file, itemId, expect, note });
  await manifest.write(JSON.stringify(entries, null, 2));
}
