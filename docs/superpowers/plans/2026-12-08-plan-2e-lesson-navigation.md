# Plan 2e: Resume, lesson page, repeat a part, previous

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** lessons remember where you are, a lesson page lets you repeat any part, and ◀ Previous lets you look back.

**Spec:** `docs/2026-12-05-chinese-speaking-app-design.md` §7m.

## Global Constraints
- Practising a part never marks a lesson done or undone; ◀ Previous never changes a recorded result.
- Saved lesson state lives in AsyncStorage (`session.<unitId>`), discarded when its tracks no longer match the unit.

## Review Focus
1. Resume after the content changed (track ids differ) → start fresh, no crash.
2. Finishing a resumed lesson clears the save; "Start again" clears it too.
3. Conversation-only practice with no "you" lines, or a unit with no dialogue → button hidden; progress bar never divides by zero.
4. ◀ Previous during an answered-but-not-continued exercise doesn't lose the pending answer.
5. Old route `/unit/<id>` (deep links, tests) still works: it is the lesson page.

### Task 1: Save/resume (`src/lessons/savedSession.ts`)
- `saveSession(session)`, `loadSession(unit): Promise<Session | null>`, `clearSession(unitId)`; `rand` restored as Math.random; mismatched tracks → null.
- `createSession(unit, rand, { part?: 'all' | 'conversation' })`: conversation = "you" lines only; `sessionProgress` counts lines when there are no items.
- Tests: round trip; content change → null; conversation part serves only lines; progress with no items.

### Task 2: Player (`UnitPlayer`) — resume, part, previous
- Props `initial?: Session`, `part`, `onComplete`; saves after each Continue (part 'all' only), clears on finish.
- ◀ Previous (after the first answered exercise): shows the previous item in a practice SpeakPanel (say mode, not graded) with "Back to the lesson".
- Route `src/app/unit/[id]/play.tsx` (`?part=conversation`, `?fresh=1`).
- Tests: save after an answer, resume continues from the saved step, finish clears; Previous shows last item and returning keeps the pending answer.

### Task 3: Lesson page (`src/app/unit/[id]/index.tsx`)
- Continue (with "n of m words done") / Start / Start again; words and phrases list (tap → `/practice/<id>`, which now finds course items); "Practise the conversation" when the unit has "you" lines.
- Tests: page shows parts; Continue appears only with a save; Start again clears it; word tap opens practice.

### Task 4: Docs, README.
