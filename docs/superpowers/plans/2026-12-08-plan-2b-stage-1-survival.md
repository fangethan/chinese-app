# Plan 2b: Stage 1 · Survival Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stage 1 (Survival) for Mandarin and Cantonese: 15 units each, a spoken "Use it" mini-dialogue in every unit, a stage test that ends with introducing yourself aloud, and a Cantonese test-out for words the learner already knows.

**Architecture:** Content stays JSON per stage (`src/content/course/<lang>-stage1.json`), built by the existing `buildStage`. Units gain an optional `dialogue` (lines spoken by "them" or "you"); each "you" line becomes a session track served as a new `use` exercise once the unit's items have started, in dialogue order. Stages gain an optional `test` list of line ids that the stage test asks for as Recall it. Test-out reuses `ExerciseRun` (Recall it, once each) and `fastTrackUnits`.

**Tech Stack:** Expo SDK 58, Expo Router, Jest + RNTL, `pinyin-pro`, `to-jyutping`.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` (§5 outline, §7a, §7d, §7f, §7g)

## Global Constraints

- $0, no accounts or keys; nothing new is downloaded.
- Every item's romanisation passes `checkRomanisation` (Mandarin `pinyin-pro`, toneSandhi false, neutral 5 allowed after the first syllable; Cantonese `to-jyutping`).
- Item `text` is Han characters only (no punctuation, digits or spaces): the sound check compares characters one for one.
- Units teach 4–8 items. Mandarin uses Simplified, Cantonese Traditional with colloquial Hong Kong words (係 唔 嘅 咗 乜嘢 邊度).
- Units ~5–10 min; an item is learned after 3 correct spoken attempts spread through the unit (§7g, unchanged).
- Stage 1 opens at 80% on the Stage 0 test (unchanged).
- Test-out is Cantonese only (§7a); tones-only answers never count as a pass (§7d).

## Review Focus

1. **Numbers the recognizer writes as digits** ("35块", "2个"): `cleanTranscript` turns 0–99 into numerals but "2" becomes 二, so 两/兩 items would always fail. Expected: 两/兩 in the reference accepts a heard "2". Content avoids 廿 and numbers ≥ 100. (Task 1 test.)
2. **Dialogue lines with punctuation or too long to check**: a "you" line with "，" would throw in `buildItems`; a 15-character line can't be judged reliably. Expected: every spoken line is pure Han and ≤ 10 characters. (Task 3/4 content tests.)
3. **Use it before the words are practised**: a dialogue line must not be asked before every item has been said once, and lines come in conversation order. (Task 2 session test.)
4. **Test-out partially passed**: only a unit whose every item was right (sounds checked) is marked done; a tones-only pass doesn't count. (Task 6 test.)
5. **Stage test for Stage 1 without the intro lines** (old stages with no `test` list keep working). (Task 5 test.)

---

### Task 1: Course model for dialogues and test lines; 两 matches "2"

**Files:** Modify `src/content/course/types.ts`, `src/content/course/index.ts`, `src/feedback/transcript.ts`; Test `__tests__/content/course.test.ts`, `__tests__/feedback/transcript.test.ts`

**Interfaces — Produces:**
- `interface DialogueLine { speaker: 'them' | 'you'; item: PracticeItem }`
- `CourseUnit.dialogue: DialogueLine[]` (empty when none)
- `CourseStage.testLines: string[]` (item ids of "you" lines said in the stage test; empty when none)
- Raw JSON: unit `dialogue?: (Raw & { speaker: 'them' | 'you' })[]`, stage `test?: string[]`
- `getCourseItem(id)` also finds dialogue lines.

- [ ] Test: a stage built from raw JSON with a 2-line dialogue exposes `unit.dialogue[1].speaker === 'you'` and `getCourseItem` finds the line; `testLines` must name existing "you" line ids (checked for every real stage).
- [ ] Test: `transcriptOutcome('2个', '两个')` passes both characters; `transcriptOutcome('2', '二')` still passes; `transcriptOutcome('12个', '两个')` fails.
- [ ] Implement; romanisation test also covers dialogue lines.
- [ ] Commit `feat: course units can hold dialogues; 两 accepts a heard 2`

### Task 2: Use it exercise

**Files:** Modify `src/lessons/session.ts`, `src/components/UnitPlayer.tsx`; Create `src/components/UseItExercise.tsx`; Test `__tests__/lessons/session.test.ts`, `__tests__/components/UseItExercise.test.tsx`

**Interfaces — Produces:** `ExerciseKind` adds `'use'`; `UseItExercise({ unit, line, onResult })`.

- [ ] Session tests: "you" lines become tracks (1 correct finishes them, like phrases); no `use` exercise until every item has a correct attempt; only the first unfinished "you" line is a candidate (conversation order); a wrong attempt brings it back like any track; `sessionSummary`/`sessionProgress` count items only (unchanged).
- [ ] Component: shows the conversation up to this line (them: characters + English, ▶ and 🐢; earlier "you" lines in characters), plays the "them" line just before automatically, then a `SpeakPanel` in `recall` mode for the learner's line (English prompt).
- [ ] UnitPlayer label "Use it", renders `UseItExercise` for `use`.
- [ ] Commit `feat: Use it mini-dialogues in units`

### Task 3: Mandarin Stage 1 content

**Files:** Create `src/content/course/mandarin-stage1.json`; Modify `index.ts`; Test `__tests__/content/course.test.ts`

15 units in the approved order (§5): greetings; me & you; numbers 1–10; numbers to 99 & prices; questions; family; countries & languages; want/have; food & drink; time; days & dates; where is…; likes; dialogue: introduce yourself; dialogue: order a drink/snack. HSK 1 vocabulary. 6–8 items, 1–2 phrases, a dialogue with 1–3 "you" lines per unit (longer in the two dialogue units). Stage `test` = the "you" lines of the introduce-yourself dialogue. Ids `m1-uN-k`, phrases `m1-uN-pk`, lines `m1-uN-dk`.

- [ ] Tests: Stage 1 exists with 15 units; every spoken text (items, phrases, lines) is pure Han and ≤ 10 characters; every unit has at least one "you" line; romanisation passes.
- [ ] Commit `feat: Mandarin Stage 1 · Survival (15 units)`

### Task 4: Cantonese Stage 1 content

Same as Task 3 in `cantonese-stage1.json`, Traditional characters and spoken Hong Kong Cantonese (e.g. 你叫咩名呀 → 我叫…; 幾多錢; 喺邊度; 我識講少少廣東話). Ids `c1-…`. Avoid 廿 and numbers ≥ 100.

- [ ] Same tests as Task 3 for Cantonese.
- [ ] Commit `feat: Cantonese Stage 1 · Survival (15 units)`

### Task 5: Stage test ends with introducing yourself

**Files:** Modify `src/lessons/stageTest.ts`, `src/components/ExerciseRun.tsx`, `src/app/test/[lang]/[stage].tsx`; Test `__tests__/lessons/test.test.ts`, `__tests__/screens/stageTest.test.tsx`

- [ ] `buildStageTest` appends one `recall` exercise per `stage.testLines` id after the Hear/Say pairs; Stage 0 unchanged.
- [ ] `ExerciseRun` uses `recall` mode for `recall` exercises; the test screen finds dialogue lines too.
- [ ] Commit `feat: Stage 1 test ends with introducing yourself`

### Task 6: Cantonese test-out

**Files:** Create `src/app/testout/[id].tsx`; Modify `src/app/index.tsx`; Test `__tests__/screens/testout.test.tsx`, `__tests__/screens/index.test.tsx`

- [ ] Home: in Cantonese, every not-done unit of an open stage ≥ 1 shows "Know these? Test out".
- [ ] Test-out screen: one `recall` per item, once (`ExerciseRun`). All correct → `fastTrackUnits('cantonese', [id])` and "Unit marked done". Otherwise list the missed words and offer the unit. Explains it needs internet (sounds must be checked).
- [ ] Commit `feat: Cantonese test-out for words you already know`

### Task 7: Docs

- [ ] Design §7e: Plan 2b done; README progress line.
- [ ] Commit `docs: Stage 1 built`
