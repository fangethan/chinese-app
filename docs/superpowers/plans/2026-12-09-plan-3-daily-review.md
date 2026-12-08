# Plan 3: Daily review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** everything learned comes back on a schedule (FSRS), graded by how it's said, per language, with a home card and a review screen.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §6.6, §7b, §7d, §7o.

## Global Constraints
- Grades come from the speaking result, never self-rating. Sounds not checked → never above Hard.
- All on the phone, works offline.

## Review Focus
1. Dates survive JSON (strings → Date on load); corrupt store → empty, no crash.
2. Deck sync is idempotent: rebuilding never resets existing cards' schedules.
3. Offline answers never grade Good/Easy.
4. Items whose id disappeared (content edited) are skipped, not crashed on.
5. A card due later today counts as due today (the home count matches the session).

### Task 1: scheduler (`src/review/scheduler.ts`)
- `gradeFrom({ outcome, tonesOnly, score, firstTry })`, `seedCard(now, missed)`, `reviewCard(card, rating, now)`, `toStored`/`fromStored`.
- Tests: grade table; seeded Good due ≥ 1 day later; Again sooner than Good; round trip.

### Task 2: deck and store (`src/review/deck.ts`, `src/review/store.ts`)
- `deckItemIds(lang, progress, myWords)`; `syncDeck(lang, ids, missed, now)`; `dueCards(lang, now, limit)`; `recordReview(lang, id, rating, now)`; `dueCount(lang, now)`.
- Tests: done-unit items join, seeds, idempotent sync, due order and limit, corrupt store, missing ids skipped.

### Task 3: screen and home card
- `/review/[lang]`: up to 20 due cards, Recall it once each (retries capped), Continue, summary, Review more.
- Home: "Daily review · N due" / "All caught up".
- Tests: a session grades each answer; home card count.

### Task 4: docs.
