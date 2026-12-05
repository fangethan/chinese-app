# Plan 1 — Speaking Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An iPhone app where the user picks a Mandarin or Cantonese practice item, hears the native model, records themselves, plays it back, and gets per-syllable tone + sound feedback with a pitch chart and a spoken correction.

**Architecture:** Expo (React Native, TypeScript) development build. All signal processing is pure TypeScript (WAV decode → YIN pitch track → syllable segmentation → speaker normalisation → template tone classifier), unit-tested with synthetic signals. Azure Speech is called over REST (pronunciation assessment + TTS) with keys held in `expo-secure-store`. A pure `evaluate()` merges tone and sound results; `buildCorrection()` produces the text and SSML for the spoken correction.

**Tech Stack:** Expo SDK (latest stable), TypeScript, jest-expo, expo-audio, expo-file-system, expo-secure-store, @react-native-async-storage/async-storage, react-native-svg, @react-navigation/native-stack, pinyin-pro.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` (§6.2–6.4, §7, §7a–7b). Later plans: 2 = course content/unit player/stage tests/placement; 3 = SRS + SQLite; 4 = shadowing, translate, compare.

## Global Constraints

- iPhone only; installed from the Mac via Xcode with a free Apple ID (`npx expo run:ios --device`).
- $0: Azure F0 only. Keys never in source or git; entered in Settings, stored with `expo-secure-store`.
- Recording format: 16 kHz, mono, 16-bit linear PCM WAV.
- Mandarin: Simplified characters, pinyin, tones 1–4 + 5 (neutral). Cantonese: Traditional characters, Jyutping, tones 1–6.
- Voices: Mandarin `zh-CN-XiaoxiaoNeural`, Cantonese `zh-HK-HiuGaaiNeural`, narrator `en-US-JennyNeural`.
- "Unsure" never counts as correct (§7b). Tone checking must work with no network.
- Correction copy template (exact): `Not quite. {char} should be {ordinal} tone, {description}: {romanisation}. You said {detectedRomanisation}.`
- No XP, streaks or reward loops anywhere.

## Review Focus

1. **Silence / no voice detected** (user taps record and says nothing, or mic too quiet) → "I didn't hear you, try again", never a score. Test in Task 4 and Task 7.
2. **Wrong syllable count** (user says extra/missing syllables) → offline segmentation still returns exactly the expected count or reports `mismatch` so the attempt is marked "try again", not graded. Test in Task 4.
3. **Pitch dropouts** (creaky Mandarin 3rd tone, whispered ends) → classifier returns `unsure`, not a wrong tone. Test in Task 5.
4. **Azure failures** (offline, 401 bad key, 429 quota) → tone feedback still shown, sound section says unavailable with a reason. Test in Task 6.
5. **Microphone permission denied** → clear message with a button to open iOS Settings; no crash. Verified in Task 9 manual check.

---

## File Structure

```
chinese-app/
  app.json, package.json, tsconfig.json, App.tsx
  README.md                         # setup: Azure F0, budget alert, weekly reinstall
  src/
    types.ts                        # shared types (Language, Tone, Syllable, results)
    audio/wav.ts                    # decodeWav
    audio/useRecorder.ts            # expo-audio recording hook (WAV options)
    audio/play.ts                   # playFile, playBase64Mp3
    pitch/yin.ts                    # trackPitch
    pitch/segment.ts                # segmentSyllables
    pitch/normalize.ts              # SpeakerProfile, toSemitones, profileFromContour
    tones/templates.ts              # Chao-number templates per language
    tones/classify.ts               # classifyTone
    tones/sandhi.ts                 # applyMandarinSandhi
    tones/describe.ts               # toneOrdinal, toneDescription, romanizeWithTone
    azure/keys.ts                   # get/save keys
    azure/pronunciation.ts          # assessPronunciation (+ parse)
    azure/tts.ts                    # synthesize (cached)
    feedback/evaluate.ts            # evaluate
    feedback/correction.ts          # buildCorrection
    content/types.ts, content/practice.ts, content/practice-*.json
    state/calibration.ts            # load/save SpeakerProfile per language
    components/PitchChart.tsx, components/SyllableRow.tsx
    screens/PracticeListScreen.tsx, SpeakScreen.tsx, SettingsScreen.tsx, CalibrationScreen.tsx
  __tests__/...                     # mirrors src/
```

## Shared types (`src/types.ts`, created in Task 1)

```ts
export type Language = 'mandarin' | 'cantonese';
export type Tone = 1 | 2 | 3 | 4 | 5 | 6;           // Mandarin 5 = neutral
export interface Syllable { char: string; base: string; tone: Tone } // base = romanisation without tone, e.g. 'ma', 'si'
export interface PitchFrame { t: number; hz: number | null }        // t seconds; null = unvoiced
export interface Segment { start: number; end: number }             // seconds
export interface SpeakerProfile { centerHz: number; stPerChao: number }
export interface ToneResult { expected: Tone; detected: Tone | null; confidence: number; status: 'correct' | 'wrong' | 'unsure'; contour: number[]; target: number[] } // contour/target: 10 points, semitones
export interface SoundResult { accuracy: number; errorType: 'None' | 'Mispronunciation' | 'Omission' | 'Insertion'; start?: number; end?: number }
export type SoundOutcome = { ok: true; perSyllable: SoundResult[] } | { ok: false; reason: 'offline' | 'auth' | 'quota' | 'unsupported' | 'error' };
export interface SyllableVerdict { syllable: Syllable; tone: ToneResult; sound: SoundResult | null; pass: boolean }
export interface Evaluation { kind: 'graded'; verdicts: SyllableVerdict[]; score: number; worst: number | null } | { kind: 'retry'; reason: 'silence' | 'mismatch' | 'unsure' }
```
(`Evaluation` is a union; write it as `type Evaluation = {...} | {...}`.)

---

### Task 1: Project scaffold, test runner, git

**Files:** Create: project via create-expo-app; `src/types.ts`; `README.md`; `.gitignore` additions. Test: `__tests__/smoke.test.ts`

**Interfaces:** Produces `src/types.ts` (above).

- [ ] **Step 1:** In the parent folder of `chinese-app/`, run `npx create-expo-app@latest sheng-tmp --template blank-typescript`, move its contents into `chinese-app/` (keep `docs/`), delete `sheng-tmp`. Set `name`/`slug` to `sheng`, iOS `bundleIdentifier` `com.personal.sheng`.
- [ ] **Step 2:** `npx expo install jest-expo jest @types/jest expo-audio expo-file-system expo-secure-store @react-native-async-storage/async-storage react-native-svg @react-navigation/native @react-navigation/native-stack react-native-screens react-native-safe-area-context expo-dev-client` and `npm i pinyin-pro`. Add `"test": "jest"` and `"jest": {"preset": "jest-expo"}` to package.json. Add `NSMicrophoneUsageDescription` = "Sheng listens to your pronunciation." via the expo-audio config plugin in app.json.
- [ ] **Step 3:** Write `__tests__/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test` → PASS.
- [ ] **Step 4:** Write `src/types.ts` exactly as above. Run `npx tsc --noEmit` → no errors.
- [ ] **Step 5:** README: Azure setup (create Speech + Translator resources, pricing tier **Free F0**, region e.g. `eastasia`; set a $1 budget alert in Cost Management), install (`npx expo run:ios --device`), "the app expires after 7 days on a free Apple ID — rerun the install command".
- [ ] **Step 6:** `git init`, `.gitignore` includes `.env*`, `ios/`, `android/`. Commit `chore: scaffold Expo app and design docs`.

### Task 2: WAV decoding

**Files:** Create `src/audio/wav.ts`. Test `__tests__/audio/wav.test.ts`

**Interfaces:** Produces `decodeWav(bytes: Uint8Array): { sampleRate: number; samples: Float32Array }` (mono, samples in [-1,1]); throws `Error('Unsupported WAV')` for non-PCM16 or >1 channel.

- [ ] **Step 1: Test** — helper `makeWav(samples: number[], rate=16000)` builds a 44-byte-header PCM16 file plus an extra `LIST` chunk before `data`. Assert: `decodeWav(makeWav([0, 0.5, -0.5])).samples` ≈ `[0, 0.5, -0.5]` (±1/32768), `sampleRate` = 16000; stereo header → throws `Unsupported WAV`.
- [ ] **Step 2:** Run `npm test -- wav` → FAIL.
- [ ] **Step 3:** Implement: walk RIFF chunks (don't assume 44-byte header — iOS writes `FLLR` padding), read `fmt `, find `data`.
- [ ] **Step 4:** Run → PASS. Commit `feat: decode PCM16 WAV`.

### Task 3: Pitch tracking (YIN)

**Files:** Create `src/pitch/yin.ts`. Test `__tests__/pitch/yin.test.ts`

**Interfaces:** Produces `trackPitch(samples: Float32Array, sampleRate: number, opts?: { frameMs?: number; hopMs?: number; minHz?: number; maxHz?: number; threshold?: number }): PitchFrame[]`. Defaults: frame 40 ms, hop 10 ms, 70–500 Hz, threshold 0.15. Frames with RMS < 0.01 → `hz: null`.

- [ ] **Step 1: Test** — synthesise 0.5 s sines (plus 2nd harmonic at 0.3 amplitude) at 120, 220, 350 Hz: median detected hz within ±2%. A linear chirp 150→300 Hz: first-quarter median < last-quarter median. 0.3 s of zeros → all `null`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement standard YIN (difference function, cumulative mean normalised difference, absolute threshold, parabolic interpolation).
- [ ] **Step 4:** Run → PASS; also assert a 3 s clip processes in < 300 ms in the test (guards the "no native module" assumption). Commit `feat: YIN pitch tracker`.

### Task 4: Syllable segmentation

**Files:** Create `src/pitch/segment.ts`. Test `__tests__/pitch/segment.test.ts`

**Interfaces:** Produces `segmentSyllables(frames: PitchFrame[], expectedCount: number, hint?: Segment[]): { ok: true; segments: Segment[] } | { ok: false; reason: 'silence' | 'mismatch' }`. If `hint` (Azure timestamps) has length `expectedCount`, return it. Otherwise: voiced runs (gaps ≥ 30 ms split, runs < 60 ms dropped); while too few, split the longest run at its lowest-pitch-change point near the middle; while too many, merge the closest pair; if voiced total < 150 ms → `silence`; if after adjustment any segment < 60 ms or the count needed > 2 splits/merges away from the raw count → `mismatch`.

- [ ] **Step 1: Test** — frames built from arrays: two voiced runs separated by 50 ms null, expected 2 → 2 segments matching runs; one long run, expected 2 → 2 segments; all null → `silence`; five short runs, expected 1 → `mismatch`; hint of right length is returned unchanged.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat: syllable segmentation`.

### Task 5: Normalisation, templates, tone classifier, sandhi

**Files:** Create `src/pitch/normalize.ts`, `src/tones/templates.ts`, `src/tones/classify.ts`, `src/tones/sandhi.ts`. Tests `__tests__/tones/*.test.ts`

**Interfaces:**
- `toSemitones(hz: number, profile: SpeakerProfile): number` = `12*log2(hz/centerHz)`.
- `profileFromContour(frames: PitchFrame[]): SpeakerProfile` → `centerHz` = median voiced hz, `stPerChao` = 2.5 (default when uncalibrated).
- `profileFromCalibration(highHz: number, lowHz: number): SpeakerProfile` → center = geometric mean; `stPerChao` = `12*log2(high/low)/4` (Chao 5 vs 1).
- `TEMPLATES: Record<Language, Partial<Record<Tone, number[]>>>` in Chao digits (exact): Mandarin `1:[5,5] 2:[3,5] 3:[2,1,1,4]` plus alt `3:[2,1,1]` (export `MANDARIN_T3_ALT`) `4:[5,1]`; Cantonese `1:[5,5] 2:[2,5] 3:[3,3] 4:[2,1] 5:[2,3] 6:[2,2]`. `templateSemitones(chao: number[], profile): number[]` resamples to 10 points, value `(c-3)*stPerChao`.
- `classifyTone(frames: PitchFrame[], seg: Segment, lang: Language, expected: Tone, profile: SpeakerProfile): ToneResult`. Neutral tone (Mandarin 5) → always `correct` with confidence 1 unless the segment is > 250 ms (then `unsure`). Contour = voiced hz in seg → semitones → resample to 10 points (linear interp over gaps). Distance = mean absolute difference against each template (both T3 variants count as 3). `detected` = nearest; `confidence` = `(d2 - d1) / d2` clamped 0–1. `unsure` if voiced coverage < 50% of segment, or confidence < 0.15; else `correct` if detected === expected else `wrong`. `target` = expected template in semitones.
- `applyMandarinSandhi(syllables: Syllable[]): Syllable[]` — 一 (base `yi`) before tone 4 → 2, before 1/2/3 → 4 (not when final); 不 (`bu`) before 4 → 2; runs of 3-3 → all but last become 2.

- [ ] **Step 1: Tests** — synthetic frames from Chao shapes with profile `{centerHz:200, stPerChao:2.5}`: each Mandarin and Cantonese template classifies as itself with status `correct`; Mandarin T2 frames with expected 3 → `wrong`, detected 2; Cantonese 33 vs 22 distinguishable with calibrated profile; 70% null frames → `unsure`; contour with ±1.5 st jitter still correct for T1/T4. Sandhi: 你好 (3,3) → (2,3); 不是 → (2,4); 一个 (个 tone 4) → (2,4); 一天 → (4,1); 第一 unchanged.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat: tone classification and Mandarin sandhi`.

### Task 6: Azure client — keys, pronunciation, TTS

**Files:** Create `src/azure/keys.ts`, `src/azure/pronunciation.ts`, `src/azure/tts.ts`. Test `__tests__/azure/*.test.ts` (mock `fetch`, `expo-secure-store`, `expo-file-system`).

**Interfaces:**
- `getAzureConfig(): Promise<{ speechKey: string; region: string } | null>`; `saveAzureConfig(c): Promise<void>` (SecureStore keys `azure.speechKey`, `azure.region`).
- `assessPronunciation(wav: Uint8Array, referenceText: string, lang: Language): Promise<SoundOutcome & { timestamps?: Segment[] }>` — POST `https://{region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language={zh-CN|zh-HK}&format=detailed`, headers `Ocp-Apim-Subscription-Key`, `Content-Type: audio/wav; codecs=audio/pcm; samplerate=16000`, `Pronunciation-Assessment: base64(JSON {ReferenceText, GradingSystem:'HundredMark', Granularity:'Phoneme', Dimension:'Comprehensive'})`. Map: no config or network error → `offline`; 401/403 → `auth`; 429 → `quota`; 400 for zh-HK → `unsupported`; else `error`. Parse `NBest[0].Words[]` → one `SoundResult` per character (Chinese words split into per-character syllables via `Syllables` when present, else word accuracy copied to each char); `Offset`/`Duration` are 100-ns ticks → seconds.
- `synthesize(ssml: string): Promise<string>` → returns local file URI. Cache key = hash of ssml; file in `FileSystem.cacheDirectory + 'tts/'`. POST `https://{region}.tts.speech.microsoft.com/cognitiveservices/v1`, `Content-Type: application/ssml+xml`, `X-Microsoft-OutputFormat: audio-24khz-48kbitrate-mono-mp3`. Throws `TtsUnavailable` on failure.

- [ ] **Step 1: Tests** — header contains base64 JSON with `ReferenceText`; a fixture response (2 words, with Offset 1000000 → 0.1 s) parses into per-char results and timestamps; 401 → `{ok:false, reason:'auth'}`; 429 → `quota`; fetch rejects → `offline`; `synthesize` called twice with same SSML hits fetch once.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit `feat: Azure pronunciation and TTS clients`.

### Task 7: Evaluate and build correction

**Files:** Create `src/feedback/evaluate.ts`, `src/feedback/correction.ts`, `src/tones/describe.ts`. Tests `__tests__/feedback/*.test.ts`

**Interfaces:**
- `evaluate(syllables: Syllable[], seg: ReturnType<typeof segmentSyllables>, tones: ToneResult[] | null, sound: SoundOutcome): Evaluation`. Segmentation `silence`/`mismatch` → `retry` with that reason. Any tone `unsure` → `retry: 'unsure'` (§7b). Syllable `pass` = tone `correct` AND (sound null/unavailable OR accuracy ≥ 60 and errorType `None`). `score` = round(mean of per-syllable (tone correct ? 50 : 0) + (sound ? accuracy/2 : 50 if tone correct)). `worst` = index of first tone-wrong syllable, else lowest sound accuracy failing syllable, else null.
- `toneOrdinal(t)` → `'first'…'sixth'`, neutral → `'neutral'`. `toneDescription(lang, t)` exact: Mandarin 1 `high and flat`, 2 `rising`, 3 `low and dipping`, 4 `falling sharply`, 5 `short and light`; Cantonese 1 `high and flat`, 2 `rising from mid to high`, 3 `mid and flat`, 4 `low and falling`, 5 `rising from low to mid`, 6 `low and flat`.
- `romanizeWithTone(lang, base, tone)` → Mandarin tone marks (mark goes on `a`/`e`; `ou` → `o`; else last vowel; `ü` supported; tone 5 unmarked), Cantonese `base + tone` (e.g. `si3`).
- `buildCorrection(lang: Language, ev: Evaluation & {kind:'graded'}): { text: string; ssml: string } | null` — null when every syllable passes. Tone error → exact copy template from Global Constraints. Sound-only error → `Close. Listen to {char} again: {romanisation}.` SSML: `<speak version="1.0" xml:lang="en-US">` with narrator voice for English parts and the language voice wrapping `{char}` and a final `<break time="300ms"/>` + `{char}`; XML-escape all text.

- [ ] **Step 1: Tests** — 妈 expected 1 detected 3 → text exactly `Not quite. 妈 should be first tone, high and flat: mā. You said mǎ.`; Cantonese 試 si3 detected 1 → `Not quite. 試 should be third tone, mid and flat: si3. You said si1.`; all pass → null; silence seg → `{kind:'retry', reason:'silence'}`; one unsure → retry `unsure`; sound `{ok:false}` with correct tones → graded, pass true; `romanizeWithTone('mandarin','lüe',4)` → `lüè`, `('mandarin','gou',3)` → `gǒu`; SSML contains `zh-HK-HiuGaaiNeural` for Cantonese and escapes `&`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit `feat: evaluation and spoken correction`.

### Task 8: Practice content and calibration storage

**Files:** Create `src/content/types.ts`, `src/content/practice-mandarin.json`, `src/content/practice-cantonese.json`, `src/content/practice.ts`, `src/state/calibration.ts`. Test `__tests__/content/practice.test.ts`, `__tests__/state/calibration.test.ts`

**Interfaces:**
- `PracticeItem { id: string; lang: Language; text: string; english: string; syllables: Syllable[] }`.
- `getPracticeItems(lang: Language): PracticeItem[]` — for Mandarin returns syllables **after** `applyMandarinSandhi` in a `spoken` field: `PracticeItem & { spoken: Syllable[] }`.
- `loadProfile(lang): Promise<SpeakerProfile | null>`, `saveProfile(lang, p): Promise<void>` (AsyncStorage key `profile.{lang}`).
- Content (12 items each). Mandarin: 妈 麻 马 骂 (ma1–4), 你好, 谢谢 (xie4 xie5), 不是, 一个, 老师, 中国, 我很好, 再见. Cantonese: 詩 史 試 時 市 事 (si1–6), 你好 (nei5 hou2), 唔該 (m4 goi1), 多謝 (do1 ze6), 早晨 (zou2 san4), 係 (hai6), 再見 (zoi3 gin3).

- [ ] **Step 1: Tests** — every item: `syllables.length === [...text].length`; Mandarin tones in 1–5, Cantonese in 1–6; ids unique; 你好 `spoken` tones = [2,3]; calibration round-trips via mocked AsyncStorage.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit `feat: practice content and calibration storage`.

### Task 9: Screens — practice list, speak, settings, calibration

**Files:** Create `src/audio/useRecorder.ts`, `src/audio/play.ts`, `src/components/PitchChart.tsx`, `src/components/SyllableRow.tsx`, `src/screens/*.tsx`; modify `App.tsx`. Test `__tests__/components/SyllableRow.test.tsx` (render with @testing-library/react-native: pass → green, wrong → red with detected romanisation).

**Interfaces:** Consumes everything above. `useRecorder(): { start(): Promise<void>; stop(): Promise<string /*uri*/>; recording: boolean; permission: 'granted'|'denied'|'undetermined' }` using expo-audio with iOS options `{ extension: '.wav', outputFormat: LINEARPCM, sampleRate: 16000, numberOfChannels: 1, linearPCMBitDepth: 16, linearPCMIsFloat: false }`.

SpeakScreen pipeline on stop: read file → `decodeWav` → `trackPitch` → in parallel `assessPronunciation` → `segmentSyllables(frames, n, timestamps)` → profile = saved calibration ?? `profileFromContour` → `classifyTone` per segment → `evaluate` → render `SyllableRow`s, `PitchChart` (user contour vs target, per syllable), buttons **Play model** (cached `synthesize` of the item text in the language voice), **Play mine**, **Try again**; if `buildCorrection` non-null, `synthesize` and auto-play it (on `TtsUnavailable`, show text and play model). Retry reasons show: silence → `I didn't hear you — try again, a little louder.`; mismatch → `I heard a different number of syllables — try again.`; unsure → `I couldn't tell the tone clearly — try again.` Sound unavailable shows reason: offline/auth (`Check your Azure key in Settings`)/quota (`Monthly free limit reached — tones still checked`)/unsupported.

PracticeList: Mandarin/Cantonese switch (header segmented control), list of items. Settings: speech key (secure text), region, **Test connection** (synthesize "你好"), link to Calibration. Calibration: per language, "say 衣 (yi1) as high as is comfortable" and "say 衣 as low as is comfortable" (Cantonese uses 詩 si1 / 時 si4 prompts) → median hz of each → `profileFromCalibration` → save.

- [ ] **Step 1:** Write SyllableRow test → FAIL → implement components → PASS.
- [ ] **Step 2:** Implement hook, player, screens, navigation. `npx tsc --noEmit` → clean; `npm test` → all PASS.
- [ ] **Step 3: Device check** (`npx expo run:ios --device`): (a) deny mic → message + "Open Settings" button; (b) say 妈 flat → green; say 马 for 妈 → red, chart, hear the correction; (c) airplane mode → tones still graded, sound section says offline; (d) silence → silence message; (e) wrong key → auth message; (f) Cantonese 詩/試/事 after calibration.
- [ ] **Step 4:** Commit `feat: speak screen with tone feedback and spoken corrections`.
