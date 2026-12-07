/**
 * Strictness test: replays the user's own recordings through the real scoring path.
 * Every deliberate mistake must fail; every careful attempt must pass.
 * Recordings live in strictness-fixtures/ (gitignored). See README → Strictness test.
 */
import * as fs from 'fs';
import * as path from 'path';
import { analyzeAttempt } from '../../src/feedback/analyze';
import { assessPronunciation } from '../../src/azure/pronunciation';
import { getPracticeItem } from '../../src/content/practice';
import type { SoundOutcome, SpeakerProfile } from '../../src/types';
import { nodeFetch } from '../helpers/nodeFetch';

jest.mock('../../src/azure/keys', () => ({
  getAzureConfig: async () => (process.env.AZURE_SPEECH_KEY && process.env.AZURE_REGION
    ? { speechKey: process.env.AZURE_SPEECH_KEY, region: process.env.AZURE_REGION }
    : null),
}));

type Entry = { file: string; itemId: string; expect: 'pass' | 'fail'; note: string; profile?: SpeakerProfile };

const dir = process.env.STRICTNESS_DIR ?? path.join(__dirname, '../../strictness-fixtures');
const manifestPath = path.join(dir, 'manifest.json');
const entries: Entry[] = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
const online = Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_REGION);
// jest-expo stubs global fetch; online runs need a real network request.
if (online) (globalThis as any).fetch = nodeFetch;

if (entries.length === 0) {
  test.skip('no strictness recordings yet (see README → Strictness test)', () => {});
}

for (const e of entries) describe(`${e.itemId}: ${e.expect} — ${e.note}`, () => {
  test(online ? 'online (tones + sounds)' : 'offline (tones only)', async () => {
    const item = getPracticeItem(e.itemId);
    if (!item) throw new Error(`unknown item ${e.itemId}`);
    const wav = new Uint8Array(fs.readFileSync(path.join(dir, e.file)));
    const sound: SoundOutcome = online
      ? await assessPronunciation(wav, item.text, item.lang)
      : { ok: false, reason: 'no-key' };
    const ev = analyzeAttempt(wav, item, e.profile ?? null, sound).evaluation;

    if (e.expect === 'fail') {
      // Offline only tones are judged, so only tone mistakes can be held to failing.
      const judged = online || /tone|said \S+\d/i.test(e.note);
      if (!judged) return;
      const passed = ev.kind === 'graded' && ev.verdicts.every((v) => v.pass);
      expect({ mistakeSlippedThrough: passed }).toEqual({ mistakeSlippedThrough: false });
    } else {
      expect(ev.kind).toBe('graded');
      if (ev.kind !== 'graded') return;
      expect(ev.verdicts.map((v) => v.tone.status)).toEqual(ev.verdicts.map(() => 'correct'));
      if (online) {
        expect(ev.soundChecked).toBe(true);
        expect(ev.verdicts.map((v) => v.pass)).toEqual(ev.verdicts.map(() => true));
      }
    }
  });
});
