# Plan 1b: Strict Checking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make online checking strict enough that a mispronunciation never passes, make offline checking honestly labelled with a one-per-session false-pass warning, and give the user a way to prove strictness with their own recordings.

**Architecture:** `evaluate()` learns whether sounds were checked and grades accordingly; the Azure client gets a `no-key` reason and a Cantonese speech-to-text fallback; the speak screen shows a "tones only" label and a session pop-up; a dev-only capture button plus a gitignored fixture folder feed a strictness test that runs every saved recording through the real scoring path.

**Tech Stack:** Expo SDK 58 (expo-file-system `File`/`Directory`/`Paths`), React Native `Alert`, Jest 30 + jest-expo, Azure Speech REST (F0).

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md`, section **7d** (and 7b).

## Global Constraints

- $0: Azure F0 only; no new paid services. No new native dependencies (no rebuild needed).
- Azure keys never in source or git; tests read them only from env vars `AZURE_SPEECH_KEY` / `AZURE_REGION`.
- The user's voice recordings never enter git: `strictness-fixtures/` is gitignored.
- Online: never show a pass unless every syllable has a correct tone AND a sound check with accuracy ≥ `SOUND_PASS` AND `errorType === 'None'`.
- `SOUND_PASS` starts at **80**.
- Offline/unchecked: never show ✓; label exactly `Tones only · sounds not checked`.
- Pop-up copy (exact): title `Sounds not checked`, body `{reason copy} This could be a false pass.` where offline reason copy is `No internet, so Sheng can only check your tones, not your sounds.`
- Pop-up shows at most once per app session.
- Missing key is its own reason (`no-key`), copy `Add your Azure key in Settings so Sheng can check your sounds.`
- Expo has changed: check SDK 58 docs before using any Expo API.

## Review Focus

1. Azure returns `ok` but with fewer/more words than characters → must not pass (padded omissions fail).
2. Cantonese transcript fallback: homophone characters (e.g. 係/系) make a correct attempt fail. Expected: fail (strict), and the strictness suite surfaces it; note in ledger, don't loosen silently.
3. The pop-up fires again on every attempt or after navigating between items → must be once per session.
4. A no-key user sees "offline" copy → must see the no-key copy.
5. A capture accidentally written inside the repo or committed → fixtures folder ignored, script copies only into it.

---

### Task 1: Strict `evaluate` with `soundChecked`

**Files:**
- Modify: `src/types.ts` (Evaluation graded variant; SoundOutcome reason union)
- Modify: `src/feedback/evaluate.ts`
- Test: `__tests__/feedback/feedback.test.ts`

**Interfaces:**
- Produces: `Evaluation` graded = `{ kind: 'graded'; verdicts; score; worst; soundChecked: boolean }`.
- Produces: `SoundOutcome` failure reasons `'offline' | 'no-key' | 'auth' | 'quota' | 'unsupported' | 'error'`.
- Produces: `SOUND_PASS = 80`.

- [ ] **Step 1: Write the failing tests** (update the existing `'tones correct, sound unavailable'` test to expect `soundChecked: false`; add:)

```ts
test('sound unavailable -> graded, soundChecked false', () => {
  const e = graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], noSound));
  expect(e.soundChecked).toBe(false);
});
test('sound checked -> soundChecked true', () => {
  const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
  expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], s)).soundChecked).toBe(true);
});
test('strict: accuracy 79 fails, 80 passes', () => {
  const at = (a: number): SoundOutcome => ({ ok: true, perSyllable: [{ accuracy: a, errorType: 'None' }] });
  expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], at(79))).verdicts[0].pass).toBe(false);
  expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], at(80))).verdicts[0].pass).toBe(true);
});
test('strict: high accuracy but Mispronunciation fails', () => {
  const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'Mispronunciation' }] };
  expect(graded(evaluate([syl('妈', 'ma', 1)], segOk(1), [tr(1, 1, 'correct')], s)).verdicts[0].pass).toBe(false);
});
test('strict: sound ok but fewer results than syllables -> missing syllable fails', () => {
  const s: SoundOutcome = { ok: true, perSyllable: [{ accuracy: 95, errorType: 'None' }] };
  const e = graded(evaluate([syl('你', 'ni', 2), syl('好', 'hao', 3)], segOk(2), [tr(2, 2, 'correct'), tr(3, 3, 'correct')], s));
  expect(e.verdicts[1].pass).toBe(false);
});
```

- [ ] **Step 2: Run** `npx jest __tests__/feedback/feedback.test.ts` — Expected: FAIL (`soundChecked` undefined; 60 threshold passes 79; missing result treated as pass).

- [ ] **Step 3: Implement.** `SOUND_PASS = 80`. When `sound.ok`, a syllable with no result counts as `{ accuracy: 0, errorType: 'Omission' }` (fails). When `!sound.ok`, pass = tone correct (lenient) and `soundChecked: false`. Add `'no-key'` to the reason union. Fix any type errors this causes in `src/app/practice/[id].tsx` and `src/feedback/copy.ts` minimally (copy text is finalised in Task 3).

- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` — Expected: all pass.

- [ ] **Step 5: Commit** `feat: strict online scoring (SOUND_PASS 80), soundChecked flag`

### Task 2: Azure client — `no-key` and Cantonese transcript fallback

**Files:**
- Modify: `src/azure/pronunciation.ts`
- Test: `__tests__/azure/azure.test.ts`

**Interfaces:**
- Consumes: `SoundOutcome` reasons from Task 1.
- Produces: `assessPronunciation(wav, referenceText, lang)` unchanged signature; returns `{ ok: false, reason: 'no-key' }` when no config; for Cantonese 400 → calls `transcribe(wav, lang)` and returns `transcriptOutcome(transcript, referenceText)`.
- Produces: `export function transcriptOutcome(transcript: string, reference: string): SoundOutcome` — strips whitespace and CJK/ASCII punctuation from the transcript; if equal to reference → every char `{ accuracy: 100, errorType: 'None' }`; if same length → per-position `None`/100 or `Mispronunciation`/0; otherwise every char `{ accuracy: 0, errorType: 'Mispronunciation' }`. No timestamps.

- [ ] **Step 1: Write the failing tests**

```ts
test('no config -> no-key', async () => { /* existing 'no config' test, expect reason 'no-key' */ });
test('transcriptOutcome exact match passes every char', () => {
  expect(transcriptOutcome('你好。', '你好')).toEqual({ ok: true, perSyllable: [{ accuracy: 100, errorType: 'None' }, { accuracy: 100, errorType: 'None' }] });
});
test('transcriptOutcome same length marks only the wrong char', () => {
  expect(transcriptOutcome('你老', '你好').perSyllable[1]).toEqual({ accuracy: 0, errorType: 'Mispronunciation' });
});
test('transcriptOutcome different length fails all', () => {
  expect(transcriptOutcome('你', '你好').perSyllable.every((r) => r.errorType === 'Mispronunciation')).toBe(true);
});
test('Cantonese 400 falls back to plain speech-to-text without the assessment header', async () => {
  // first fetch -> 400; second fetch (no 'Pronunciation-Assessment' header, language=zh-HK) -> { RecognitionStatus: 'Success', DisplayText: '你好。' }
  // expect ok true, two passing chars, and second request headers lack Pronunciation-Assessment
});
test('Cantonese fallback that also fails -> unsupported', async () => { /* 400 then 400 -> { ok:false, reason:'unsupported' } */ });
```

- [ ] **Step 2: Run** `npx jest __tests__/azure` — Expected: FAIL.

- [ ] **Step 3: Implement** `transcribe` (same endpoint, `format=detailed`, no `Pronunciation-Assessment` header; read `DisplayText`, `RecognitionStatus !== 'Success'` → treat as empty transcript = fail all) and `transcriptOutcome`. Network errors in the fallback → `offline`; non-OK → `unsupported`.

- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` — Expected: pass.

- [ ] **Step 5: Commit** `feat: no-key reason and Cantonese speech-to-text fallback`

### Task 3: Speak screen — "tones only" label and once-per-session pop-up

**Files:**
- Create: `src/feedback/uncheckedWarning.ts`
- Modify: `src/feedback/copy.ts`, `src/app/practice/[id].tsx`
- Test: `__tests__/feedback/uncheckedWarning.test.ts`, `__tests__/screens/speak.test.tsx`

**Interfaces:**
- Consumes: `Evaluation.soundChecked`, `SoundOutcome` reasons.
- Produces: `takeUncheckedWarning(): boolean` — true the first call per JS session, false after; `resetUncheckedWarningForTests(): void`.
- Produces: `SOUND_UNAVAILABLE_COPY` with exact copy for `offline` and `no-key` from Global Constraints (others keep their meaning, drop "tones were still checked" since the label says it); `TONES_ONLY_LABEL = 'Tones only · sounds not checked'`; `FALSE_PASS_SUFFIX = 'This could be a false pass.'`.

- [ ] **Step 1: Write the failing tests**

```ts
// uncheckedWarning.test.ts
test('warns once per session', () => {
  resetUncheckedWarningForTests();
  expect(takeUncheckedWarning()).toBe(true);
  expect(takeUncheckedWarning()).toBe(false);
});
```

```tsx
// speak.test.tsx — render SpeakScreen via renderRouter (await it) with mocked recorder, File.bytes,
// assessPronunciation -> { ok:false, reason:'offline' }, analyzeAttempt -> graded all-pass soundChecked:false,
// synthesize -> rejects, Alert.alert spied.
test('unchecked pass shows tones-only label, no ✓, and one pop-up across two attempts', async () => {
  // press Speak, press Stop -> expect text 'Tones only · sounds not checked'; no text containing '✓'
  // Alert.alert called once with ('Sounds not checked', '<offline copy> This could be a false pass.')
  // press Try again, Stop -> Alert.alert still called once
});
test('checked pass shows ✓ and no label', async () => { /* soundChecked:true -> '✓' present, label absent, no Alert */ });
```

- [ ] **Step 2: Run** `npx jest __tests__/feedback/uncheckedWarning.test.ts __tests__/screens` — Expected: FAIL.

- [ ] **Step 3: Implement.** In the result view: score shows `✓` only when `!correction && soundChecked`; when `!soundChecked` show `TONES_ONLY_LABEL` under the score plus the reason copy (replaces the current `SOUND_UNAVAILABLE_COPY` line). After setting a graded result with `!soundChecked`, `if (takeUncheckedWarning()) Alert.alert('Sounds not checked', \`${copy} ${FALSE_PASS_SUFFIX}\`)`.

- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass.

- [ ] **Step 5: Commit** `feat: tones-only label and once-per-session false-pass warning`

### Task 4: Strictness capture and test harness

**Files:**
- Create: `src/dev/strictnessCapture.ts`, `scripts/pull-strictness.sh`, `__tests__/strictness/strictness.test.ts`, `strictness-fixtures/README.md` (force-added; folder otherwise ignored)
- Modify: `src/app/practice/[id].tsx` (dev-only buttons), `.gitignore`, `README.md` (how to record and run)

**Interfaces:**
- Consumes: `analyzeAttempt(wav, item, profile, sound)`, `assessPronunciation`, `getPracticeItem`, `decodeWav`.
- Produces: `saveStrictnessSample(recordingUri: string, itemId: string, expect: 'pass' | 'fail', note: string): Promise<void>` — copies the WAV to `Paths.document/strictness/<itemId>-<expect>-<timestamp>.wav` and appends `{ file, itemId, expect, note }` to `Paths.document/strictness/manifest.json`.
- Produces: fixture format `strictness-fixtures/manifest.json` = `Array<{ file: string; itemId: string; expect: 'pass' | 'fail'; note: string; profile?: SpeakerProfile }>`.

- [ ] **Step 1: Write the failing test** for `saveStrictnessSample` (mock expo-file-system like existing tests: writes WAV copy and appends manifest entry; second call appends, doesn't overwrite).

- [ ] **Step 2: Run it** — Expected: FAIL (module missing).

- [ ] **Step 3: Implement** `saveStrictnessSample`; in the speak screen, when `__DEV__` and a result exists, show two small buttons `Save as correct` / `Save as mistake`; the mistake button prompts for a short note with `Alert.prompt` (iOS).

- [ ] **Step 4: Write `__tests__/strictness/strictness.test.ts`:**
  - If `strictness-fixtures/manifest.json` is missing → `test.skip` with a message pointing at README.
  - For each entry: decode WAV, `sound` = real `assessPronunciation` when `AZURE_SPEECH_KEY` and `AZURE_REGION` are set (mock `getAzureConfig` to return them; Node 22 global `fetch`), else `{ ok:false, reason:'no-key' }`.
  - Assert: `expect: 'fail'` → result is `retry` or graded with some `pass === false`. `expect: 'pass'` with a key → graded, every verdict passes, `soundChecked` true. Without a key, `pass` entries only assert tones (no syllable has a wrong tone).
  - Name each case `"<itemId>: <note>"` so failures read as a list of mistakes that slipped through.

- [ ] **Step 5: `scripts/pull-strictness.sh`**: copies `strictness/` from the booted simulator's app container (`xcrun simctl get_app_container booted com.personal.sheng data`) into `strictness-fixtures/`. Add `strictness-fixtures/*` and `!strictness-fixtures/README.md` to `.gitignore`. README section: record on the simulator (uses the Mac mic) or download the app container from a device in Xcode → Devices; run `AZURE_SPEECH_KEY=… AZURE_REGION=… npx jest __tests__/strictness`.

- [ ] **Step 6: Run** `npx jest && npx tsc --noEmit && npx expo lint && git status --short` — Expected: pass; strictness suite skipped; no fixture files staged.

- [ ] **Step 7: Commit** `feat: strictness capture and recording-based strictness test`

### Task 5: Tune thresholds with the user's recordings (needs the user)

- [ ] **Step 1:** User records, per language, at least: each tone said wrong once, z/zh and s/sh swaps, a dropped syllable in a two-syllable item, and two careful correct attempts per item. Pull them with the script.
- [ ] **Step 2: Run** the strictness suite with a key. Expected first run: some failures.
- [ ] **Step 3:** For each mistake that passes, raise `SOUND_PASS` or tighten the tone threshold; for each correct attempt that fails, record it as a ruling rather than loosening silently. Stop when all mistakes fail and correct attempts pass, or report the conflicting pairs to the user.
- [ ] **Step 4: Commit** `tune: thresholds from strictness recordings` (thresholds only; recordings stay local).
