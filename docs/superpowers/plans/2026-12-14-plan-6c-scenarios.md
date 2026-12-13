# Plan 6c: Scenarios on the Practice tab

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restaurant, Taxi and Family dinner role-plays in Mandarin and Cantonese, on the Practice tab, each
opening once its lessons are done.

**Architecture:** A scenario is a course unit with only a conversation. Its source is
`content-src/<lang>-scenarios.txt` in the existing lesson format (header `H|99|Scenarios|<ms|cs>|0`) plus one
new line type `R|<unit id>,<unit id>…` (the lessons it needs). `npm run content:build` builds it like a stage.
`src/content/course/index.ts` builds the scenarios with `buildStage`, adds them to `UNITS`/`ITEMS` (so the
existing player, `getUnit` and the course tests work), and exports `getScenarios(lang)`. They are played with the
existing conversation player (`/unit/<id>/play?part=conversation`), so speaking, grading, open answers and the
"practised ✓" end screen are reused. `courseLines` includes them, so all sentence checks cover them.

**Spec:** `docs/superpowers/specs/2026-12-14-sentence-checks-and-scenarios-design.md` (Goal 4)

## Global Constraints

- Scenario ids: `ms-u1..3` (Mandarin), `cs-u1..3` (Cantonese); order Restaurant, Taxi, Family dinner.
- Requires: Restaurant `m1-u15,m2-u3,m2-u1`; Taxi `m2-u6,m1-u4,m1-u7`; Family dinner `m1-u6,m3-u9,m4-u12`
  (Cantonese: same with `c` prefix).
- Practice card copy: title `🍜 Restaurant` / `🚕 Taxi` / `👨‍👩‍👧 Family dinner`; locked subtitle
  `Opens after: <lesson titles joined by ", ">`.
- Every scenario line passes the readings test, back-translation, Tatoeba matching and the review.

## Rulings (deviations from the mockups)

- No score / best / "tricky lines to Daily review" / "Try in Cantonese" summary and no "Listen first" in this
  version: the existing conversation end screen ("Conversation practised ✓") is reused. Cost if wrong: one small
  follow-up PR.
- No separate intro route: the scenario's goal (what happens) is the conversation's first screen title and the
  card's subtitle. Cost if wrong: one small screen later.

## Review Focus

- A scenario that requires a unit id that doesn't exist would never open — Task 1 test asserts every required id
  is a real unit of the same language.
- Fast-tracked (placement/test-out) lessons count as done — Task 2 uses `isUnitDone`.
- The language switch on Practice changes which scenarios show — Task 2 test.

---

### Task 1: Content and loading

**Files:** `scripts/build-stage.mjs` (add `R`), `content-src/{mandarin,cantonese}-scenarios.txt`,
`src/content/course/{mandarin,cantonese}-scenarios.json`, `src/content/course/index.ts`,
`src/content/course/types.ts` (`requires?: string[]` on `CourseUnit`), `package.json` `content:build` already
globs `content-src/*.txt`; `src/content/checks.ts` (include scenarios);
Tests: `__tests__/content/buildStage.test.ts` (R line), `__tests__/content/scenarios.test.ts`.
**Produces:** `getScenarios(lang: Language): CourseUnit[]`.

- [ ] Tests: `R|a,b` after a U puts `requires: ['a','b']` on that unit; `R` before any U fails.
  `getScenarios('mandarin').map(u => u.title)` is `['Restaurant','Taxi','Family dinner']` (same for Cantonese);
  every scenario has 12–17 dialogue lines and no items; every `requires` id is a real unit of that language;
  `getUnit('ms-u1')` returns it; readings check passes for every scenario line; `courseLines` includes `ms-u1-d1`.
- [ ] FAIL → implement → PASS → commit.

### Task 2: Practice tab section

**Files:** `src/app/(tabs)/drills.tsx`; Test `__tests__/screens/drills.test.tsx`.
Section label `Scenarios`; one card per scenario: open → `/unit/<id>/play?part=conversation`; locked → not
pressable, `🔒` title prefix, subtitle `Opens after: …` listing the titles of the required lessons not yet done.
End screen button in `UnitPlayer` says `Back to Practice` for scenario units (`unit.stage === 99`).

- [ ] Tests: no progress → Restaurant shows "Opens after: Order a drink, At a restaurant, Shopping and paying";
  with those three done → pressing Restaurant opens `/unit/ms-u1/play?part=conversation`; Cantonese selected →
  Cantonese scenarios.
- [ ] FAIL → implement → PASS → `npm run verify` → PR.
