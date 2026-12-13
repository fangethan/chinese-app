# Plan 6b: Sentence checks over the whole course

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every course line (both languages) has recorded results from Apple back-translation, Tatoeba human
sentences and a native-editor review, and a test fails while any line is unchecked or flagged without a ruling.

**Architecture:** Three producers each write their own committed file under `content-checks/`; one Jest gate
reads them against the live course. Apple back-translation runs inside the app (dev screen opened by URL, so it
works in the Simulator and on the phone); Tatoeba matching is a Mac script over files in
`~/.honeytalk-data/tatoeba`; the review file is written by the reviewer.

**Tech Stack:** TypeScript, Jest, expo-translate-text (existing `translate()`), expo-file-system, Node .mjs scripts.

**Spec:** `docs/superpowers/specs/2026-12-14-sentence-checks-and-scenarios-design.md` (Goals 2–3)

## Global Constraints

- No new dependencies. Tatoeba files are never committed. Nothing leaves the phone except via the cable.
- Result files: `content-checks/<lang>-apple.json`, `<lang>-human.json`, `<lang>-review.json`, each
  `{ [lineId]: { text: string, ... } }`; `text` is the line's Chinese when checked, so edits make results stale.
- A ruling is a string beginning `ruling: ` that says why a flag is a false alarm.

## Review Focus

- A line edited after it was checked must fail the gate (stale `text`) — Task 5 test.
- A meaning check that passes everything — Task 1 known-bad cases.
- Traditional vs simplified in Tatoeba (cmn mixes both) — Task 4 fixture includes a traditional cmn sentence.
- Story answers have no English — checked by review only; Task 5 asserts they need a review entry.
- Translator not downloaded on the device — Task 2 screen says so and writes nothing.

---

### Task 1: Course lines and the meaning rule

**Files:** Create `src/content/checks.ts`; Test `__tests__/content/checks.test.ts`
**Produces:** `type CheckLine = { id: string; text: string; english?: string }`,
`courseLines(lang: Language): CheckLine[]` (unit words, phrases, dialogue lines; story sentences, questions, and
answers (id `<questionId>-a<n>`, no english); unique ids), `meaningAgrees(apple: string, ours: string): boolean`
(lowercase; strip punctuation; drop stop words; crude stem (`'s`, `-s`, `-es`, `-ed`, `-ing`); true when they share
a content word, or when either has none).

- [ ] Test: `meaningAgrees('I want to buy this.', "I'd like to buy this.")` true;
  `meaningAgrees('The Don River', "don't")` false; `meaningAgrees('It is very cold', 'hot')` false;
  `meaningAgrees('Hello', 'Hello!')` true; `courseLines('mandarin')` includes `m2-u1-d2` with english
  "I'd like to buy this." and a story answer id ending `-a1` with no english; ids unique.
- [ ] Run, see FAIL; implement; run, see PASS; commit.

### Task 2: Back-translation screen

**Files:** Create `src/app/dev/backtranslate.tsx`; Test `__tests__/screens/backtranslate.test.tsx`
**Consumes:** `courseLines`, `translate(text, from, 'en')` and `cantoneseCode()` from `src/lookup/translate.ts`.
Route `/dev/backtranslate?lang=mandarin|cantonese`. From-language: mandarin `zh-Hans`; cantonese
`cantoneseCode() ?? 'zh-Hant'`. Translates lines in order, shows "n of N", writes
`Documents/backtranslate-<lang>.json` = `{ [id]: { text, apple } }`. First result `needs-download`/`unavailable`
→ shows "Download the translator for this language first" and writes nothing.

- [ ] Test (mocked translate returning `EN:<text>`): after Start, the file JSON has `m1-u1-1` with
  `apple: 'EN:<its text>'`; with translate returning `needs-download`, the message shows and no file is written.
- [ ] FAIL → implement → PASS → commit.

### Task 3: Pull results from the device

**Files:** Create `scripts/pull-backtranslations.sh <lang> [deviceId]` — no device: booted Simulator
(`simctl get_app_container booted com.personal.sheng data`); with device: `xcrun devicectl device copy from
--device <id> --domain-type appDataContainer --domain-identifier com.personal.sheng --source
Documents/backtranslate-<lang>.json`. Writes `content-checks/<lang>-apple.json`. (Manual; verified in Task 6.)

### Task 4: Tatoeba matches

**Files:** Create `scripts/match-tatoeba.mjs <lang> [dataDir]`; Test `__tests__/scripts/matchTatoeba.test.ts`
Normalise: drop punctuation and spaces; for mandarin map traditional→simplified per character using
`assets/dict/cedict.json` single-character entries. Match course `text` exactly after normalising against
`cmn_sentences.tsv` / `yue_sentences.tsv`. Output `{ [id]: { text, tatoeba: number, english: string[] } }`
(English from `<lang>-eng_links.tsv` + `eng_sentences.tsv`), matched lines only.

- [ ] Test with a temp fixture dir: cmn `我想买这个。` and traditional `我想買這個。` both match `m2-u1-d2`,
  English filled from links; an unmatched line is absent.
- [ ] FAIL → implement → PASS → commit.

### Task 5: The gate

**Files:** Test `__tests__/content/sentenceChecks.test.ts`
For each language and each `courseLines` line: review entry exists with current text and `verdict` `ok` or a
ruling; lines with english: apple entry exists with current text, and `meaningAgrees(apple, english)` or a
human match or the review verdict is a ruling. Failure message lists every failing id with both Englishes.

- [ ] Test the gate's helper on fixtures (stale text fails; flagged without ruling fails; ruling passes).
- [ ] Commit (the gate goes red until Task 6 fills the files).

### Task 6: Run it and fix

- [ ] Mandarin in the Simulator, Cantonese on the phone (dev build via cable), pull both; run Tatoeba.
- [ ] Native-editor review of every line; write `<lang>-review.json`; fix wrong lines in `content-src/`,
  `npm run content:build`, re-run back-translation for changed lines.
- [ ] `npm run verify` green; PR lists every content change with before/after and why.
