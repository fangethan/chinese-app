# Plan 2a: Lesson Engine + Stage 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Sheng from a fixed practice list into a course: units with built-in repetition, a stage map, a stage test, and Stage 0 (Sounds) for Mandarin and Cantonese, with a Cantonese placement check.

**Architecture:** Course content is JSON per language/stage, built into the existing `PracticeItem` shape and verified against dictionaries in tests. A pure session scheduler decides the next exercise and enforces the repetition rule. Exercise screens reuse one extracted `SpeakPanel` (the existing speak/feedback UI), and a unit player route runs a session. Progress lives in AsyncStorage (SQLite arrives with Plan 3).

**Tech Stack:** Expo SDK 58, Expo Router, AsyncStorage, `pinyin-pro` (already installed), `to-jyutping` 3.1.1 (BSD-2-Clause, dev dependency for verification), Jest 30 + jest-expo.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §7g (with §5, §7a, §7b, §7d, §7f).

## Global Constraints

- $0 and no accounts: only built-in iPhone speech (§7f). No new native modules.
- Units ~5–10 min, 4–8 items each.
- Exercise kinds: `tone-id` (Hear it), `say` (Say it), `recall` (Recall it), `shadow` (Shadow it). (`dialogue` is Plan 2b.)
- Repetition: an item is done after **3 correct** spoken attempts (`say`/`recall`/`shadow`), with **≥ 2 other exercises** between two exercises on the same item whenever another item is available. A wrong attempt re-queues the item **2–3 exercises later**. A "try again" (retry) result is neither correct nor wrong: the same exercise stays.
- An item can't block a unit forever: after **6 wrong** spoken attempts it is marked `struggling`, stops being scheduled, and is flagged for review; the unit can still finish.
- Tones-only passes (sounds not checked) count as correct but are recorded as `tonesOnly`.
- Unlocking: units in order; stage test after all units; next stage at **≥ 80%** on the test.
- Stage test: ~20 exercises (10 `tone-id`, 10 `say`), no in-test repetition; a retry result lets the learner re-record (max 3), then counts wrong.
- Cantonese placement requires Cantonese calibration first (otherwise level tones are always "unsure").
- Content: every Mandarin item's pinyin must equal `pinyin-pro`'s reading (tone numbers, after the item's own text); every Cantonese item's Jyutping must equal `to-jyutping`'s. A mismatch fails the test suite.
- Characters shown with pinyin/Jyutping; English meaning on every item.
- Repo is public: no personal data or recordings in content.

## Review Focus

1. A learner who keeps getting one item wrong → unit still finishes (struggling cap), item flagged.
2. The same item twice in a row while other items remain → never.
3. Leaving a unit mid-way → no crash; unit restarts next time (resuming is out of scope), progress of completed units kept.
4. Uncalibrated Cantonese learner opens placement → sent to calibrate first, not given a stream of "try again".
5. Multi-reading characters (e.g. 了, 一, 不 with sandhi) → verifier compares dictionary tones (before sandhi), not spoken tones.

---

### Task 1: Course model and content verifier

**Files:**
- Create: `src/content/course/types.ts`, `src/content/course/index.ts`, `src/content/course/mandarin-stage0.json`, `src/content/course/cantonese-stage0.json` (one unit each to start; Task 7 fills them)
- Modify: `src/content/practice.ts` (export the item builder as `buildItems(lang, raw)`)
- Test: `__tests__/content/course.test.ts`

**Interfaces:**
- Produces: `interface CourseUnit { id: string; lang: Language; stage: number; index: number; title: string; goal: string; items: PracticeItem[]; phrases: PracticeItem[]; placementTags?: string[] }`
- Produces: `interface CourseStage { lang: Language; stage: number; title: string; units: CourseUnit[] }`
- Produces: `getStages(lang): CourseStage[]`, `getUnit(id): CourseUnit | undefined`, `getCourseItem(id): PracticeItem | undefined` (searches practice items too, so the existing practice screen and strictness tools keep working).
- JSON shape per stage file: `{ stage, title, units: [{ id, title, goal, items: Raw[], phrases?: Raw[], placementTags?: string[] }] }` where `Raw = { id, text, roman, english }` (same as practice JSON).

- [ ] **Step 1: Write failing tests:** stages load for both languages; unit ids and item ids unique across the whole course and practice list; each unit has 4–8 items; every Mandarin item's tone-numbered pinyin equals `pinyin(text, { toneType: 'num', type: 'array' })` (ü written `v` in pinyin-pro → normalise to `ü`/`v` consistently with the content format); every Cantonese item's Jyutping equals `ToJyutping.getJyutpingList(text)` readings; a deliberately wrong fixture (`{ text: '妈', roman: 'ma3' }`) is reported by the checker function `checkRomanisation(lang, raw)` with the expected reading.
- [ ] **Step 2: Run** `npx jest __tests__/content/course.test.ts` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement.** `npm install --save-dev to-jyutping@3.1.1 --legacy-peer-deps`. `checkRomanisation` lives in `src/content/course/verify.ts` (imported only by tests). Seed each stage file with one real unit (Mandarin "The four tones on ma": 妈 麻 马 骂 + 吗 neutral; Cantonese "Six tones on si": 詩 史 試 時 市 事).
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit` — Expected: pass.
- [ ] **Step 5: Commit** `feat: course model with dictionary-verified content`

### Task 2: Session scheduler (repetition rule)

**Files:**
- Create: `src/lessons/session.ts`
- Test: `__tests__/lessons/session.test.ts`

**Interfaces:**
- Consumes: `CourseUnit`.
- Produces: `type ExerciseKind = 'tone-id' | 'say' | 'recall' | 'shadow'`; `interface Exercise { kind: ExerciseKind; itemId: string }`.
- Produces: `type Outcome = 'correct' | 'wrong' | 'retry'`; `interface ItemState { correct: number; wrong: number; tonesOnly: number; status: 'new' | 'learning' | 'done' | 'struggling' }`.
- Produces: `createSession(unit: CourseUnit, rand?: () => number): Session`, `nextExercise(s: Session): Exercise | null` (null = unit complete), `recordOutcome(s: Session, ex: Exercise, outcome: Outcome, tonesOnly?: boolean): Session` (immutable), `sessionSummary(s): { done: string[]; struggling: string[]; tonesOnly: string[] }`.
- Order: one `tone-id` per item first; then `say` for each item; after an item's first correct `say`, its later exercises alternate `recall` and `say`; phrases get `shadow` once items are learning. `tone-id` outcomes don't count toward the 3.

- [ ] **Step 1: Write failing tests** (seeded `rand`): every item gets one tone-id first; an item needs 3 correct spoken attempts to be done; never the same item twice in a row while another unfinished item exists; ≥2 exercises between repeats when ≥3 items are unfinished; wrong re-queues 2–3 later; retry repeats the same exercise; 6 wrongs → struggling and no longer scheduled; unit with all items done/struggling → `nextExercise` null; recall only after a first correct say; summary lists tonesOnly items.
- [ ] **Step 2: Run** `npx jest __tests__/lessons/session.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as a small queue with per-item cool-down counters.
- [ ] **Step 4: Run** `npx jest` — Expected: pass.
- [ ] **Step 5: Commit** `feat: lesson session scheduler with spaced repetition inside a unit`

### Task 3: Extract the speak panel

**Files:**
- Create: `src/components/SpeakPanel.tsx`
- Modify: `src/app/practice/[id].tsx` (becomes a thin wrapper)
- Test: existing `__tests__/screens/speak.test.tsx` must stay green; add `__tests__/components/SpeakPanel.test.tsx`

**Interfaces:**
- Produces: `<SpeakPanel item={PracticeItem} mode={'say' | 'recall' | 'shadow'} onResult={(r: { outcome: Outcome; tonesOnly: boolean }) => void} />`.
  - `say`: as today (▶ Native available before speaking).
  - `recall`: shows English only; characters, romanisation and ▶ Native hidden until after the first graded attempt.
  - `shadow`: plays the model automatically once on mount, then waits for the learner.
  - `onResult`: graded with every verdict passing → `correct` (+`tonesOnly = !soundChecked`); graded with a failure → `wrong`; retry → `retry`.
- [ ] **Step 1: Write failing tests** for the three modes and the onResult mapping (mock recognize/voice like speak.test).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** by moving the existing screen body into the component; the practice screen renders `<SpeakPanel mode="say" … />`.
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass, including the unchanged speak.test cases.
- [ ] **Step 5: Commit** `refactor: shared SpeakPanel for lessons and free practice`

### Task 4: Exercises and the unit player

**Files:**
- Create: `src/components/ToneIdExercise.tsx`, `src/app/unit/[id].tsx`, `src/state/progress.ts` (just `markUnitDone`)
- Test: `__tests__/components/ToneIdExercise.test.tsx`, `__tests__/screens/unit.test.tsx`

**Interfaces:**
- Consumes: `createSession/nextExercise/recordOutcome`, `SpeakPanel`, `speakModel`.
- Produces: `src/state/progress.ts` with `markUnitDone(lang, unitId, summary): Promise<void>` storing done units under `progress.{lang}` (Task 5 adds the rest of the progress API to this file).
- Produces: `<ToneIdExercise item onResult />`: plays the item (▶ again button), shows tone buttons (Mandarin 1–4 + neutral when the item has one; Cantonese 1–6) per syllable; correct only if every syllable's tone is picked right; shows the right answer after a wrong pick.
- Unit player: header with unit title and a progress bar (done items / total); renders the current exercise; after a result shows **Continue**; at the end shows a summary (items learned, items to practise, tones-only note) and **Back to course**.

- [ ] **Step 1: Write failing tests:** tone-id correct/wrong mapping and answer reveal; the player walks a 2-item unit to completion with mocked panels (all correct), calls `markUnitDone`, and shows the summary; a wrong answer causes the item to reappear later.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass.
- [ ] **Step 5: Commit** `feat: unit player with Hear it, Say it, Recall it and Shadow it`

### Task 5: Progress and the course home

**Files:**
- Create: `src/app/practice/index.tsx` (the old list moves here as "Free practice")
- Modify: `src/state/progress.ts` (full API), `src/app/index.tsx` (stage map)
- Test: `__tests__/state/progress.test.ts`, `__tests__/screens/index.test.tsx` (update)

**Interfaces:**
- Produces (AsyncStorage key `progress.{lang}`): `loadProgress(lang): Promise<Progress>`, `markUnitDone(lang, unitId, summary)`, `isUnitUnlocked(progress, unit): boolean`, `isStageTestUnlocked(progress, stage): boolean`, `recordStageTest(lang, stage, score, failedItemIds)`, `isStageUnlocked(progress, stage): boolean`, `fastTrackUnits(lang, unitIds)`, `useProgress(lang)` (refreshes on focus).
  - `Progress = { doneUnits: string[]; struggling: string[]; tonesOnly: string[]; tests: Record<number, { score: number; passed: boolean }>; flagged: string[]; fastTracked: string[] }`.
- Home: language switch and calibrate banner stay; then each stage as a section: units with ✓ done / ▶ next / 🔒 locked, then the stage test row; a "Free practice" link to the old list; Settings and the dev link stay.

- [ ] **Step 1: Write failing tests:** first unit unlocked, second locked until the first is done; stage test locked until all units done; stage 1 locked until test score ≥ 80; fast-tracked units count as done; home renders stage 0 units with the right lock states and the Free practice link (renderRouter).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass.
- [ ] **Step 5: Commit** `feat: course progress and stage map home`

### Task 6: Stage test and Cantonese placement

**Files:**
- Create: `src/lessons/test.ts`, `src/app/test/[lang]/[stage].tsx`, `src/app/placement.tsx`
- Modify: `src/app/index.tsx` (placement entry on Cantonese Stage 0 when nothing is done yet)
- Test: `__tests__/lessons/test.test.ts`, `__tests__/screens/placement.test.tsx`

**Interfaces:**
- Produces: `buildStageTest(stage: CourseStage, rand?): Exercise[]` (10 tone-id + 10 say, distinct items, interleaved), `scoreTest(results: Outcome[]): number` (0–100).
- Produces: `placementPlan(stage: CourseStage): { exercises: Exercise[]; tagOf: Record<string, string> }` and `fastTrackFrom(stage, passedTags: string[]): string[]` (unit ids whose every `placementTags` entry passed).
- Placement screen: if not calibrated for Cantonese → message + link to calibrate; else runs the exercises, then shows which units were fast-tracked and saves them.
- Test screen: runs exercises once each (retry re-records up to 3 times), shows score, pass/fail, and items missed; calls `recordStageTest`.

- [ ] **Step 1: Write failing tests:** test has 20 distinct exercises split 10/10; scoring; ≥80 passes; retry handling (3 retries → wrong); placement fast-tracks only units whose tags all passed; placement screen shows calibrate prompt when uncalibrated.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest && npx tsc --noEmit && npx expo lint` — Expected: pass.
- [ ] **Step 5: Commit** `feat: stage test and Cantonese placement check`

### Task 7: Stage 0 content for both languages

**Files:**
- Modify: `src/content/course/mandarin-stage0.json`, `src/content/course/cantonese-stage0.json`

**Content (items are real, common words, 4–8 per unit, each with English):**
- Mandarin (10 units): four tones on ma (妈 麻 马 骂 吗); tones 1 & 4 (e.g. 八 爸 书 树 …); tones 2 & 3 (e.g. 茶 好 鱼 雨 …); neutral tone (e.g. 妈妈 爸爸 谢谢 我们 …); b p m f d t n l; g k h j q x; zh ch sh r vs z c s (minimal pairs, e.g. 四 / 是, 字 / 纸); finals incl. ü and -n/-ng (e.g. 女 绿 很 冷 …); tone pairs (two-syllable words covering the combinations); tone changes (你好, 一个, 一起, 不是, 不要 …).
- Cantonese (8 units, each with `placementTags`): six tones on si (`tones-1..6`); level tones 1/3/6 (`tones-136`); rising tones 2/5 (`tones-25`); low falling 4 (`tone-4`); entering tones -p/-t/-k (e.g. 十 食 一 八 …, `entering`); n/l and ng- (e.g. 你 / 李, 我 / 牙, `nl-ng`); gw/kw and initial sounds (`gw-kw`); everyday tone pairs (`pairs`).

- [ ] **Step 1: Author the units.** Every item must pass the Task 1 verifier; where a character has several readings, pick an item whose reading the dictionary gives first, or choose another word.
- [ ] **Step 2: Run** `npx jest __tests__/content` — Expected: pass (no verifier mismatches).
- [ ] **Step 3: Build and check on the simulator:** `npx expo run:ios --no-bundler --device <sim>`; walk the first Mandarin unit end to end (tone-id → say → recall), check the stage map and the placement calibrate prompt. Note anything only a real iPhone can show.
- [ ] **Step 4: Commit** `content: Stage 0 sounds for Mandarin and Cantonese`
