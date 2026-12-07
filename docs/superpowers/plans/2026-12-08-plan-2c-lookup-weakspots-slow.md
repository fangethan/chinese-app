# Plan 2c: Look it up, Weak-spot Drills, Slow Voice — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 🐢 slow native voice everywhere, weak-spot tracking with a "Practise my weak spots" drill, and a Look it up page (English → Mandarin + spoken Cantonese with pronunciation; Chinese → English; photo of a menu → per-word breakdown + translation).

**Architecture:** Slow voice is a rate option on the existing voice module. Weak spots are extracted from each graded attempt by a pure function and stored per language; a drill builds a synthetic `CourseUnit` from course items and runs in the existing unit player. Look it up uses compact dictionary assets built at dev time from CC-CEDICT (`cedict-json`) and CC-Canto, searched on the phone; sentences go through Apple's on-device translator (`expo-translate-text`), photos through a small local Expo module wrapping Apple Vision.

**Tech Stack:** Expo SDK 58, `expo-speech` (rate), `expo-image-picker` 58.0.10, `expo-translate-text` 0.4.0 (MIT), local Expo module `modules/sheng-ocr` (Swift, Vision), `cedict-json` 1.3.20251213 (CC BY-SA 4.0, dev dependency, data only), CC-Canto + CC-CEDICT Cantonese readings (CC BY-SA 3.0), `pinyin-pro`, `to-jyutping` (moves to a runtime dependency), Jest.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §7h, §7i, §7j (with §7d, §7f, §7g).

## Global Constraints

- $0, no accounts or keys. Everything on-device except Apple speech recognition (existing) and the one-time translation model download (Apple, free).
- Downloading CC-Canto files from cantonese.org requires the user's explicit OK first (filenames and sizes stated). Without it, Task 5 is skipped and Cantonese results fall back to the written form + `to-jyutping`.
- Dictionary credits (CC-CEDICT, CC-Canto with licences and links) shown in Settings → About the dictionaries.
- Slow voice rate: **0.6**.
- Weak spots: per confusion type; mistake +1, correct attempt containing the target −0.5 (floor 0); card when a count is **≥ 2** and **≥ 3** course items contain it.
- Look it up result: Mandarin (Simplified + pinyin) and Cantonese (spoken word from CC-Canto + Jyutping; else Traditional + Jyutping labelled **written**), English glosses, ▶ Mandarin, ▶ Cantonese, 🐢, Practise saying it (≤ 6 characters; Cantonese only on CC-Canto words), ⭐ save.
- Translation: iOS 18+ only; Cantonese side of sentences uses Apple's Cantonese if the framework offers it at runtime, else Traditional written Chinese labelled **written**. Not testable in the simulator.
- Dictionary assets ≤ 15 MB total, loaded lazily the first time Look it up opens (not at app start).
- Native changes (new modules, camera permission string) need a rebuild.

## Review Focus

1. English search for common words ranks the everyday word first ("chopsticks" → 筷子, "porridge" → 粥, "what" → 什么 / 乜嘢), not a rare character.
2. Translator unavailable (iOS < 18, model not downloaded, simulator) → clear message, dictionary breakdown still shown, no crash.
3. Photo with no Chinese text, or a blurry photo → "No Chinese text found", not an empty screen.
4. Weak-spot counts can't grow from the same attempt twice, and a fixed habit fades.
5. Practise saying it on a dictionary word with a multi-reading character uses the dictionary's reading, not a guess.

---

### Task 1: Slow voice

**Files:** Modify `src/speech/voice.ts`, `src/components/SpeakPanel.tsx`, `src/components/ToneIdExercise.tsx`. Test: `__tests__/speech/voice.test.ts`, `__tests__/components/SpeakPanel.test.tsx`, `__tests__/components/ToneIdExercise.test.tsx`.

**Interfaces:** `speakModel(text, lang, opts?: { slow?: boolean })` and `SpokenPart.slow?: boolean` → `Speech.speak(..., { rate: slow ? 0.6 : undefined })`. A `🐢` button (accessibilityLabel "Play slowly") next to ▶ Native / ▶ Hear it again.

- [ ] Step 1: failing tests — `speakModel(.., { slow: true })` passes `rate: 0.6`; normal passes no rate; SpeakPanel and ToneId show "Play slowly" which calls `speakModel(text, lang, { slow: true })`.
- [ ] Step 2: run — FAIL. Step 3: implement. Step 4: `npx jest && npx tsc --noEmit && npx expo lint` — pass.
- [ ] Step 5: commit `feat: slow native voice (0.6x)`.

### Task 2: Weak-spot tracking

**Files:** Create `src/weakspots/confusions.ts`, `src/weakspots/store.ts`. Modify `src/components/SpeakPanel.tsx` (record after each graded result). Move `to-jyutping` to `dependencies`. Test: `__tests__/weakspots/confusions.test.ts`, `__tests__/weakspots/store.test.ts`.

**Interfaces:**
- `type Confusion = { kind: 'tone' | 'initial' | 'final'; expected: string; heard: string }`; key `"tone:3>2"`, `"initial:zh>z"`.
- `confusionsFrom(item: PracticeItem, ev: Evaluation, sound: SoundOutcome): { mistakes: Confusion[]; correctTargets: string[] }` — tone confusions from verdicts with `tone.status === 'wrong'`; sound confusions by comparing the expected syllable's initial/final with the reading of the heard character at the same position (Mandarin: `pinyin-pro` patterns `initial` / `final`; Cantonese: `to-jyutping` reading split by a Jyutping initial regex) — only when lengths match; `correctTargets` = keys of every tone/initial/final the attempt got right.
- `recordAttempt(lang, result)`, `loadWeakSpots(lang): Promise<Record<string, number>>`, `topWeakSpots(counts, n): string[]` (count ≥ 2, highest first), `describeWeakSpot(key, lang): string` (plain words, e.g. "tone 3 comes out as tone 2", "zh comes out as z").
- [ ] Step 1: failing tests — 马 said as tone 2 → `tone:3>2`; 是 heard as 四 (Mandarin) → `initial:sh>s`; 你 heard as 李 (Cantonese) → `initial:n>l`; length mismatch → no sound confusions; store: +1 per mistake, −0.5 per correct target, floor 0; `topWeakSpots` threshold 2; descriptions.
- [ ] Steps 2–4: FAIL → implement → pass (`npx jest && npx tsc --noEmit && npx expo lint`).
- [ ] Step 5: commit `feat: track tone and sound confusions per language`.

### Task 3: Weak-spot drill

**Files:** Create `src/weakspots/drill.ts`, `src/components/UnitPlayer.tsx` (move the player out of `src/app/unit/[id].tsx`), `src/app/weak/[lang].tsx`. Modify `src/app/index.tsx` (card), `src/app/unit/[id].tsx` (uses `UnitPlayer`). Test: `__tests__/weakspots/drill.test.ts`, `__tests__/screens/index.test.tsx`.

**Interfaces:** `buildWeakSpotUnit(lang, keys: string[], progress: Progress, rand?): CourseUnit | null` — items (≤ 6) from the course whose spoken tones/initials/finals contain the keys, preferring units done or unlocked; null when fewer than 3 match. Unit id `weak-{lang}`; `UnitPlayer` takes an optional `onComplete` (the drill doesn't mark a course unit done).
- [ ] Step 1: failing tests — drill picks only matching items, prefers reached units, null under 3; home shows "Practise my weak spots" with the description when counts qualify, hidden otherwise.
- [ ] Steps 2–4. Step 5: commit `feat: Practise my weak spots drill`.

### Task 4: Mandarin dictionary and search

**Files:** Create `scripts/build-dictionaries.mjs`, `assets/dict/cedict-entries.json`, `assets/dict/cedict-index.json`, `src/lookup/dictionary.ts`. Add `cedict-json` (dev). Test: `__tests__/lookup/dictionary.test.ts` (runs on the built assets).

**Interfaces:**
- Build script writes compact entries `[trad, simp, pinyinNumbered, glosses[]]` and an inverted index of English gloss words → entry ids; strips surname/variant/classifier-only and "old variant of" entries from the index.
- Ranking (pure, tested): exact full-gloss match > gloss word as the first gloss > shorter glosses > fewer characters; plus a commonness boost from a frequency list if an openly licensed one is available (verify licence before adding; otherwise boost entries appearing in the course or whose characters all appear in the top common characters of CEDICT itself).
- `loadDictionary(): Promise<void>` (lazy, once), `searchEnglish(q, limit=10): DictEntry[]`, `lookupChinese(word): DictEntry[]`, `segment(text): { word: string; entry: DictEntry | null }[]` (longest match, Simplified or Traditional).
- [ ] Step 1: failing tests — "porridge" top 3 contains 粥; "chopsticks" first is 筷子; "what" first is 什么; segment("我想喝粥") → 我 / 想 / 喝 / 粥; Traditional input segments too; assets ≤ 15 MB.
- [ ] Steps 2–4. Step 5: commit `feat: offline Mandarin dictionary with English search`.

### Task 5: Cantonese dictionary (needs the user's OK to download)

**Files:** Extend `scripts/build-dictionaries.mjs`; create `assets/dict/canto-*.json`; extend `src/lookup/dictionary.ts`. Test: `__tests__/lookup/canto.test.ts`.

**Interfaces:** `cantoneseFor(entry: DictEntry): { text: string; jyutping: string; spoken: boolean }` — CC-Canto spoken word matched by English gloss when one exists, else Traditional + Jyutping from the CC-CEDICT Cantonese readings (fallback `to-jyutping`) with `spoken: false`; `searchEnglishCantonese(q)`.
- [ ] Step 0: ask the user to download `cccanto-170202.zip` (1.28 MB) and `cccedict-canto-readings-150923.zip` (1.87 MB) from cantonese.org; if declined, mark this task skipped and use `to-jyutping` only.
- [ ] Step 1: failing tests — "what" → 乜嘢 mat1 je5 (spoken); "porridge" → 粥 zuk1; a word with no CC-Canto entry → written + Jyutping.
- [ ] Steps 2–4. Step 5: commit `feat: Cantonese dictionary with spoken words`.

### Task 6: Translator, photo text, photo picker

**Files:** Add `expo-translate-text@0.4.0`, `expo-image-picker` (via `npx expo install`); create `modules/sheng-ocr/` (local Expo module: `recognizeChinese(uri): Promise<string[]>` using `VNRecognizeTextRequest`, `.accurate`, languages `["zh-Hans","zh-Hant","en-US"]`); create `src/lookup/translate.ts`, `src/lookup/ocr.ts`; app.json camera/photos permission strings. Test: `__tests__/lookup/translate.test.ts`, `__tests__/lookup/ocr.test.ts` (modules mocked).

**Interfaces:** `translate(text, from: 'en'|'zh-Hans'|'zh-Hant', to: 'en'|'zh-Hans'|'zh-Hant'|'yue'): Promise<{ ok: true; text: string } | { ok: false; reason: 'unsupported-ios' | 'needs-download' | 'unavailable' | 'error' }>`; `cantoneseTranslationAvailable(): Promise<boolean>`; `pickPhoto(source: 'camera'|'library'): Promise<string | null>`; `readChineseLines(uri): Promise<string[]>` (lines containing at least one CJK character).
- [ ] Step 1: failing tests for result mapping, availability, line filtering. Steps 2–4. If `expo-translate-text` fails to build on SDK 58, replace it with a local module of the same interface (ledger ruling).
- [ ] Step 5: commit `feat: on-device translation and Chinese photo reading`.

### Task 7: Look it up page, My words, credits

**Files:** Create `src/app/lookup.tsx`, `src/components/LookupResult.tsx`, `src/state/myWords.ts`, `src/app/practice/custom.tsx` (Practise saying it on an arbitrary item). Modify `src/app/_layout.tsx` (header 🔍 button on every screen), `src/app/index.tsx` (Look it up entry), `src/app/settings.tsx` (About the dictionaries). Test: `__tests__/screens/lookup.test.tsx`, `__tests__/state/myWords.test.ts`.

**Interfaces:** search box (English or Chinese); 📷 Take photo / Choose photo; result cards per §7h; sentence result: translation + breakdown (each word tappable into a card); photo: list of lines → tap → breakdown + translation; ⭐ toggles a saved item `{ text, lang, roman, english }` in `myWords.{lang}`; My words list on the page. Practise saying it builds a `PracticeItem` from the dictionary reading (pinyin tone numbers / Jyutping) and opens `/practice/custom`.
- [ ] Step 1: failing tests — "porridge" shows 粥 with zhōu and zuk1; a sentence shows translation + breakdown; translator unavailable → message + breakdown; photo lines listed and tappable; no Chinese → "No Chinese text found"; ⭐ saves and lists; Practise hidden for > 6 characters and for written-only Cantonese.
- [ ] Steps 2–4. Step 5: commit `feat: Look it up page with photo reading and My words`.

### Task 8: Build and verify on the phone

- [ ] Rebuild (`npx expo prebuild --platform ios --clean`, then `npx expo run:ios`), simulator first (dictionary, photo reading from the library, slow voice, weak-spot card), then the iPhone when reachable (translation incl. Cantonese availability on iOS 27, camera). Record what only the phone can show.
