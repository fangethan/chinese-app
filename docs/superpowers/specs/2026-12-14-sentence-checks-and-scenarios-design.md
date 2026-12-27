# Sentence checks and Scenarios — design (approved 2026-12-14)

## Why

The worst thing HoneyTalk can do is teach something false: wrong characters, a sentence that doesn't mean its
English, or Chinese words in English order. There is no native speaker to check the course, so correctness has
to come from several independent automatic checks; a mistake must get past all of them to ship. Scenarios
(longer real-life role-plays) are then built only from lines that pass.

## Goals

1. **Look it up never presents a word-by-word gloss as a sentence.** The word-by-word view keeps each word's
   meaning, but loses its "▶ Mandarin / ▶ Cantonese / 🐢 Slow" buttons that played the words in English order, and
   is labelled "Word meanings, in English order — not a sentence". Whole sentences (play, save) come only from
   Apple's translator.
2. **Four checks over every course line** (words, phrases, conversation lines, story sentences and questions, in
   both languages), each independent of the others:
   1. *Readings* (exists): pinyin / jyutping match the dictionaries.
   2. *Back-translation*: Apple's on-device translator turns each Chinese line into English; the result is
      compared with the lesson's English. Apple's translator is a different system from the author, so it doesn't
      share the author's blind spots.
   3. *Human sentences*: lines are matched against Tatoeba (CC-BY 2.0 FR), sentences written and translated by
      people, in Mandarin (cmn), Cantonese (yue) and English. A match is human confirmation of the Chinese.
   4. *Native-editor review*: a dedicated review pass reading each multi-word line only for grammar, word order,
      naturalness, register, and whether Cantonese lines are real spoken Cantonese (not Mandarin read aloud).
3. **A gate.** Every line has a recorded result. A line ships only if the checks agree, or a written ruling in
   the checks file explains why a flag is a false alarm (e.g. Apple says "Hello" for 你好吗 vs our "How are you?"
   is fine). Fixes go through the normal PR flow, with the changes listed for the user.
4. **Scenarios on the Practice tab** (mockups approved 2026-12-14): Restaurant, Taxi, Family dinner, in Mandarin
   and Cantonese, each 12–16 lines; the app voices the other side, you speak yours (graded like Use it); some
   turns open ("your choice", with a hint). Intro screen (what happens, what you'll need, words from your
   lessons, Start / Listen first), summary (score, best, tricky lines go into Daily review, "Try in Cantonese").
   A scenario opens once the lessons whose words it uses are done; locked ones say which lessons open them.
   Lines come from Tatoeba human sentences where one fits; every line passes the four checks.

## Non-goals

- No native-speaker workflow, spreadsheet export or in-app "verified" badges (no native speaker available).
- No AI or network at run time: checks run on the Mac before shipping; the app stays offline and private.
- No paid services, no accounts. Tatoeba data is downloaded once, with the user's permission, and not committed
  (only small derived results are).

## Anti-goals

- A check that silently passes everything (each check gets a test with a known-bad line that it must flag).
- Scenarios written freely from scratch without passing the checks.
- Locking scenarios behind Stage 6.

## Approaches considered (checks)

- **Native-speaker spreadsheet** — the only real guarantee; rejected for now (no speaker; too slow).
- **One AI review only** — cheap, but shares the author's blind spots; kept only as one of four checks.
- **Four independent checks with a gate (chosen)** — different systems must agree; human data where it exists.

## How (decided)

- Back-translation (changed 2026-12-27): by Tencent's Hy-MT3 on the Mac, `scripts/back-translate.mjs`. Apple's needs
  the phone, and was run there once to compare the two on the lessons' sentences, read without knowing whose was
  whose. Wrong: Mandarin 19 of 632 (Tencent 23), Cantonese 162 of 645 (Tencent 61). So Look it up asks Tencent's first.
- Tatoeba matching and the result file are Mac-side scripts in `scripts/`; Tatoeba files live outside git.
- Results and rulings: `content-checks/` (committed), one file per language, readable diff on every content PR.
- Scenarios reuse the lesson conversation (Use it) screen and `SpeakPanel`, the course JSON pipeline
  (`content-src/` → `npm run content:build`), progress storage and Daily review's struggling list.

## Left to the builder

File names, the similarity rule that flags a back-translation for review, exact scenario scripts, and which
lessons each scenario requires (from the words it uses).
