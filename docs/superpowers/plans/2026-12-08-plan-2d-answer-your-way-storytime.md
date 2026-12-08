# Plan 2d: Answer it your way + Storytime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open "you" lines in Use it conversations, checked against fixed lists of accepted answers, and Stage 1 stories with spoken comprehension questions, for both languages.

**Architecture:** Stage JSON gains `slots` (word lists) and `stories`; a dialogue line gains `open` (answer patterns). `src/lessons/openAnswer.ts` expands patterns into `PracticeItem`s and matches a transcript against them. `SpeakPanel` gets an `answers` prop: recognize first, pick the matched answer, then grade it as usual. Stories are a new route `/story/[id]` using the same panel; progress stores finished stories.

**Tech Stack:** Expo SDK 58, Expo Router, Jest + RNTL.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §7k, §7l (also §7d, §7f, §7g).

## Global Constraints

- The app never judges meaning: only exact matches against generated accepted answers pass.
- Every generated answer, story sentence and question passes `checkRomanisation`, is pure Han, ≤ 10 characters.
- Matching uses the same spelling variants as `transcriptOutcome` (喇/啦 …) and the digit rules.
- Stage tests stay guided (no open lines).
- Offline open line → example answer, tones only, usual warning.

## Review Focus

1. **Recognizer heard a near-miss of a listed answer** (美国 said as 没国): must be graded against that answer and fail, not "try again" forever. (Task 1 matching tests.)
2. **Open answer with digits** ("三十块" heard "30块") must match. (Task 1.)
3. **Offline open line**: never a full pass; switches to the example. (Task 2 test.)
4. **Story question answered with a listed but wrong fact**: lists hold only correct facts, so it can't pass. (Task 5 content test: no question accepts a contradicting answer — reviewed by hand.)
5. **Story unlock and progress persistence** across app restarts. (Task 4 test.)

---

### Task 1: Answer lists and matching (`src/lessons/openAnswer.ts`)

- `expandAnswers(lang, lineId, patterns: {text, roman}[], slots: Record<string, Raw[]>): PracticeItem[]` — `{name}` in text and roman replaced by each slot word; cartesian over slots; ids `${lineId}~${n}`; duplicates removed.
- `matchAnswer(heard: string, answers: PracticeItem[]): { kind: 'match' | 'attempt'; item } | { kind: 'none'; closest: PracticeItem }` — match = every char equal under spelling variants (after `cleanTranscript`); attempt = same length as an answer with ≥ half chars equal (best one); none otherwise (closest = most chars in common).
- Export `sameChar` from transcript.ts.
- Tests: country pattern expands with romanisation; match with 啦/喇 and "30块"; near miss → attempt; unrelated → none with closest.

### Task 2: SpeakPanel `answers` mode

- Prop `answers?: PracticeItem[]`, `example` = `item`. Shows the English prompt, "Answer your way", 💡 Ideas (pattern-like examples: up to 4 answers).
- On stop: `checkSounds(uri, item.text, lang)`; if ok → `matchAnswer(heard)`: match/attempt → grade `analyzeAttempt` against that answer with `transcriptOutcome(heard, answer.text)`; show "You said: …". none → retry with "I heard X. That's not an answer I can check. Try: …".
- Not ok (offline etc.) → switch to the example (reveal it), result retry with "Answering your own way needs internet…"; later attempts grade the example tones only.
- Tests in `__tests__/components/SpeakPanel.test.tsx` style (mocked recognizer): match passes; attempt fails with heard-as; none is retry; offline switches to example.

### Task 3: Open lines in Stage 1 content

- Stage `slots` and line `open` in both stage-1 JSONs; `DialogueLine.answers?: PracticeItem[]` built in `buildStage`; UseItExercise passes `answers`.
- Open lines (both languages): u1 how are you; u6 brother / sister; u7 country; u9 food, drink; u11 weekday; u13 activity, how much.
- Tests: every generated answer passes romanisation and the Han/length rule; each open line's example is one of its answers; stage test lines are never open.

### Task 4: Storytime engine and screen

- Types: `Story { id, lang, stage, title, english, sentences: PracticeItem[], questions: { item: PracticeItem; answers: PracticeItem[] }[] }`; `CourseStage.stories`. `getStory(id)`.
- Progress: `stories: Record<string, { score: number }>`, `recordStory(lang, id, score)`.
- Route `/story/[id]`: Listen (▶ all, per sentence ▶/🐢, Show words, tap for English) → Questions (each once, open SpeakPanel, retries cap 3) → score + done.
- Home: story rows under each stage's units, locked until the stage test is unlocked.
- Tests: screen walks listen → questions → saves score; home shows story locked/open.

### Task 5: Stage 1 stories content

- Two stories per language (Wang Ming; at the café / cha chaan teng), 5–7 sentences, 3–4 questions each, accepted answers = the correct facts in short and full forms.
- Tests: romanisation, Han/length rule, each question has ≥ 2 answers.

### Task 6: Docs

- README "Built so far" line; design §7e marks Plan 2d done.
