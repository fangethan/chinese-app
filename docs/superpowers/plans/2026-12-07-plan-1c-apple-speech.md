# Plan 1c: Apple Built-in Speech (No Azure) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every Azure feature with the iPhone's built-in speech so Sheng is free all year with no account, card or key, while keeping checking strict.

**Architecture:** A `speech/recognize.ts` module runs Apple's recognizer on the WAV Sheng already records and turns the top transcript into a strict per-character `SoundOutcome`; a `speech/voice.ts` module speaks model words and corrections with installed iOS voices. The speak screen swaps its Azure calls for these, Azure code and the key screen are deleted, and the strictness check for sounds moves into a dev-only screen because recognition only runs on the phone.

**Tech Stack:** Expo SDK 58, `expo-speech` ~58.0.4 (AVSpeechSynthesizer), `expo-speech-recognition` 58.2.0 (SFSpeechRecognizer, config plugin), Jest 30 + jest-expo.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §7f (with §7d for warning/label behaviour).

## Global Constraints

- $0 forever: no network service that needs an account, key or card. No Azure anywhere after this plan.
- Install with `npx expo install expo-speech expo-speech-recognition`; remove `expo-secure-store` (package + plugin). Native rebuild required (`npx expo run:ios`).
- Recognition: `lang` `zh-CN` (Mandarin) / `zh-HK` (Cantonese); `audioSource: { uri }` from the recorded WAV; `maxAlternatives: 1`; `addsPunctuation: false`; **never** pass `contextualStrings`.
- Strict match: top transcript, punctuation/whitespace stripped, must equal the item text character for character (existing `transcriptOutcome` semantics, incl. `heard`).
- Sounds-not-checked behaviour unchanged from 7d: "Tones only · sounds not checked", no ✓, once-per-session pop-up.
- New reasons for `SoundOutcome` failure: `'offline' | 'not-allowed' | 'unsupported' | 'error'` (Azure-only reasons `no-key`, `auth`, `quota` removed).
- Copy (exact):
  - offline: `No internet, so Sheng can only check your tones, not your sounds.` (unchanged)
  - not-allowed: `Allow Speech Recognition for Sheng in iOS Settings so it can check your sounds.`
  - unsupported: `Speech recognition for this language isn't available on this iPhone, so only your tones were checked.`
  - error: `The sound check had a problem, so only your tones were checked.`
  - no voice: `No {Mandarin|Cantonese} voice on this iPhone. Add one in Settings → Accessibility → Spoken Content → Voices → Chinese.`
- app.json plugin `expo-speech-recognition` with `speechRecognitionPermission`: `Sheng checks your pronunciation by recognising what you said.` and the existing microphone string.
- Repo is public: no keys, recordings or personal data.

## Review Focus

1. Recognizer returns the expected word via autocorrect even when mispronounced → can't be fixed in code, but the dev strictness screen must make it visible (slipped-through list).
2. Recognition never ends (no `end`/`result` event) → must time out (15 s) to `error`, not spin forever.
3. Recognition events from a previous attempt leaking into the next → listeners removed after each run; one run at a time.
4. iPhone has no zh-HK voice → clear "no voice" message, not a silent button.
5. Spoken correction and recording overlap → `stopSpeaking()` called before recording starts (like `stopPlayback`).

---

### Task 1: Strict recognition sound check

**Files:**
- Create: `src/feedback/transcript.ts` (move `transcriptOutcome` + `cleanTranscript` out of `src/azure/pronunciation.ts`)
- Create: `src/speech/recognize.ts`
- Modify: `src/types.ts` (failure reasons)
- Test: `__tests__/speech/recognize.test.ts`, move transcript tests from `__tests__/azure/azure.test.ts` to `__tests__/feedback/transcript.test.ts`

**Interfaces:**
- Produces: `transcriptOutcome(transcript: string, reference: string): SoundOutcome` (unchanged behaviour, new home).
- Produces: `checkSounds(wavUri: string, referenceText: string, lang: Language, timeoutMs = 15000): Promise<SoundOutcome>`.
  - Starts `ExpoSpeechRecognitionModule.start({ lang, audioSource: { uri }, interimResults: false, maxAlternatives: 1, addsPunctuation: false, requiresOnDeviceRecognition: false })` after `requestSpeechRecognizerPermissionsAsync()` (denied → `not-allowed`).
  - First final `result` → `transcriptOutcome(results[0].transcript, referenceText)`. `nomatch`, or `end` with no result → `transcriptOutcome('', ref)` (fails every char).
  - `error` codes: `network` → `offline`; `not-allowed` → `not-allowed`; `service-not-allowed` (recognizer unavailable: offline without on-device assets, Dictation off) → `unavailable`; `language-not-supported` → `unsupported`; `no-speech`/`speech-timeout` → `transcriptOutcome('', ref)`; anything else → `error`.
  - Timeout → `abort()` and `error`. Always remove all listeners before resolving. A second call while one runs aborts the first.

- [ ] **Step 1: Write failing tests** with `jest.mock('expo-speech-recognition')` exposing a fake module whose `addListener(event, cb)` records callbacks and whose `start` lets the test emit events. Cases: exact match → all pass with `heard`; homophone (`是` for `事`) → fail with `heard: '是'`; `nomatch` → fail all; each error-code mapping (table-driven); permission denied → `not-allowed`, `start` not called; timeout (fake timers) → `error` and `abort` called; listeners removed after resolve (no callbacks left); `contextualStrings` never passed and `lang`/`audioSource` passed through.
- [ ] **Step 2: Run** `npx jest __tests__/speech __tests__/feedback/transcript.test.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** after `npx expo install expo-speech-recognition`; add the plugin + permission string to `app.json`.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` — Expected: pass.
- [ ] **Step 5: Commit** `feat: strict sound check with Apple speech recognition`

### Task 2: Built-in voices for model words and corrections

**Files:**
- Create: `src/speech/voice.ts`
- Modify: `src/feedback/correction.ts` (replace `ssml` with `spoken`), `__tests__/feedback/feedback.test.ts`
- Test: `__tests__/speech/voice.test.ts`

**Interfaces:**
- Produces: `type SpokenPart = { text: string; lang: 'en' | Language }`.
- Produces: `buildCorrection(lang, ev): { text: string; spoken: SpokenPart[] } | null` — same `text` as today; `spoken` is the old SSML sequence as parts: e.g. `[{en:'Not quite.'},{zh:char},{en:'should be first tone, high and flat.'},{en:'You said it with a third tone. Listen.'},{zh:char}]`.
- Produces: `pickVoice(voices: Voice[], lang: Language | 'en'): Voice | null` — matches `zh-CN` / `zh-HK` / `en-US` (fallback any `en-*`), prefers higher `quality`.
- Produces: `speakParts(parts: SpokenPart[]): Promise<void>` (sequential `Speech.speak` with `onDone`/`onError`, resolves when the last finishes), `speakModel(text: string, lang: Language): Promise<void>`, `stopSpeaking(): void`, `class VoiceUnavailable extends Error { lang }` thrown when no voice exists for a Chinese part.

- [ ] **Step 1: Write failing tests:** `pickVoice` picks Enhanced over Default and the right locale, returns null for a missing zh-HK; `speakParts` calls `Speech.speak` in order with each part's voice/language and resolves after the last `onDone`; missing Cantonese voice → rejects `VoiceUnavailable`; `buildCorrection` tests assert `spoken` parts instead of SSML (drop the XML-escaping test, keep the text tests).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** after `npx expo install expo-speech`. Cache `getAvailableVoicesAsync()` per session.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` — Expected: pass.
- [ ] **Step 5: Commit** `feat: native voice and spoken corrections with built-in iOS voices`

### Task 3: Wire the screen, remove Azure

**Files:**
- Modify: `src/app/practice/[id].tsx`, `src/app/settings.tsx`, `src/feedback/copy.ts`, `src/audio/useRecorder.ts` (call `stopSpeaking()` with `stopPlayback()`), `app.json`, `package.json`, `README.md`
- Delete: `src/azure/` (all), `__tests__/azure/`, `__tests__/helpers/nodeFetch.ts`, `__tests__/strictness/nodeFetch.test.ts`
- Test: `__tests__/screens/speak.test.tsx`, `__tests__/audio/useRecorder.test.tsx`

**Interfaces:**
- Consumes: `checkSounds`, `speakModel`, `speakParts`, `stopSpeaking`, `VoiceUnavailable`, `buildCorrection().spoken`.
- Produces: `SOUND_UNAVAILABLE_COPY` keyed by the four new reasons (exact copy above); `noVoiceCopy(lang)`.

- [ ] **Step 1: Update tests first:** speak screen mocks `../../src/speech/recognize` and `../../src/speech/voice` instead of Azure; add: model button with `VoiceUnavailable` shows the no-voice copy; a graded wrong result calls `speakParts` with the correction parts; `not-allowed` shows its copy under a tones-only result. useRecorder: starting a recording calls `stopSpeaking`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Screen: `checkSounds(uri, item.text, lang)` replaces `assessPronunciation` (analysis no longer gets Azure timestamps; `analyzeAttempt` already segments without them). ▶ Native → `speakModel`. Correction → `speakParts`; if speaking fails for any reason, the written correction still shows (no retry, no error banner). Settings: delete the Azure section; add a short "Speech" section: sounds are checked by Apple speech recognition (needs internet unless Chinese dictation is downloaded on the iPhone), and how to download better voices. Remove `expo-secure-store` dependency and plugin. README: delete the Azure section; describe the built-in speech, permissions, and voices.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint && git grep -niE "azure|secure-store|ssml"` — Expected: pass; grep finds only docs history (design doc/plans).
- [ ] **Step 5: Commit** `refactor: remove Azure; Sheng uses only built-in iPhone speech`

### Task 4: In-app strictness check (dev only)

**Files:**
- Create: `src/dev/runStrictness.ts`, `src/app/dev/strictness.tsx`
- Modify: `src/app/index.tsx` (dev-only link), `README.md` (Strictness section), `__tests__/strictness/strictness.test.ts` (tones only; drop key/online branch)
- Test: `__tests__/dev/runStrictness.test.ts`

**Interfaces:**
- Consumes: saved samples (`Paths.document/strictness/manifest.json`, `StrictnessEntry` incl. `profile`), `analyzeAttempt`, `checkSounds`.
- Produces: `runStrictness(entries, deps?): Promise<StrictnessReport[]>` where `StrictnessReport = { entry: StrictnessEntry; outcome: 'ok' | 'slipped-through' | 'wrongly-failed' | 'not-judged'; heard?: string; detail: string }`. A `fail` entry that is graded with every verdict passing → `slipped-through`; a `pass` entry that is retry or has any failing verdict → `wrongly-failed`; a `fail` entry whose sounds weren't checked and whose note isn't a tone mistake → `not-judged`.

- [ ] **Step 1: Write failing tests** for `runStrictness` with injected `checkSounds`/`analyzeAttempt` fakes covering each outcome.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the runner and a screen (only reachable when `__DEV__`) that loads the manifest, runs every entry one at a time, and lists results with slipped-through and wrongly-failed at the top. README: Strictness section describes the screen; Jest harness checks tones only.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass.
- [ ] **Step 5: Commit** `feat: in-app strictness check using the real recognizer`

### Task 5: Build and verify on the simulator

- [ ] **Step 1:** `export LANG=en_US.UTF-8 && npx expo run:ios --device "iPhone 17"` (native rebuild for the new modules). Expected: Build Succeeded.
- [ ] **Step 2:** In the app: ▶ Native on a Mandarin and a Cantonese item plays a voice (or shows the no-voice copy); Speak → Stop on an item shows a graded or tones-only result without errors in the Metro log; Settings shows no Azure section.
- [ ] **Step 3:** Record findings (which voices exist on the simulator, whether recognition ran or reported offline/not-allowed) in the ledger; anything that only a real iPhone can show goes to the final report.
