# Plan 6a: Look it up — word meanings are not a sentence

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The word-by-word view can no longer be heard or read as a Chinese sentence.

**Architecture:** In `src/app/(tabs)/lookup.tsx`, `wordByWord()` stops rendering `sayRow(...)` and its label says
what it is. Each word tile still opens the word (with its own audio). `sayRow` stays for Apple's whole-sentence
translation, which is in Chinese order.

**Tech Stack:** Expo SDK 58, Expo Router, Jest + expo-router/testing-library.

**Spec:** `docs/superpowers/specs/2026-12-14-sentence-checks-and-scenarios-design.md` (Goal 1)

## Global Constraints

- Label copy, exact: `Word meanings, in English order — not a sentence`
- No new files, no new dependencies; remove code the change makes dead.

## Review Focus

- A sentence translated by Apple still has ▶/🐢 for the whole sentence (must not regress): pinned by the
  existing test "a sentence is translated…" plus an assertion in Task 1.

---

### Task 1: Remove "say it all" from word by word, relabel it

**Files:**
- Modify: `src/app/(tabs)/lookup.tsx` (`wordByWord`)
- Test: `__tests__/screens/lookup.test.tsx`

- [ ] **Step 1: Replace the test "the word-by-word answer can be heard as a whole…" with:**

```ts
test('word by word is labelled as word meanings and cannot be played as a sentence', async () => {
  const view = await renderRouter(routes, { initialUrl: '/lookup' });
  await search(view, 'Can i get a peach oolong milk tea less ice less sugar');
  expect(await view.findByText('Word meanings, in English order — not a sentence')).toBeTruthy();
  expect(view.queryByLabelText('Say it all in Mandarin')).toBeNull();
  expect(view.queryByLabelText('Say it all in Cantonese slowly')).toBeNull();
});
```

and in "a sentence is translated, with a word-by-word breakdown" add
`expect(view.getByLabelText('Say it all in Mandarin')).toBeTruthy();`. Update the two tests that find
`'Word by word'` to find the new label.

- [ ] **Step 2: Run** `npx jest __tests__/screens/lookup.test.tsx` — Expected: the new test FAILS (label missing, button present).
- [ ] **Step 3: In `wordByWord`, drop the `sayRow(...)` line and the now-unused `known`; label text becomes the exact copy above.**
- [ ] **Step 4: Run** `npm run verify` — Expected: all pass.
- [ ] **Step 5: Commit** (stage the two files by name), push a branch, open the PR.
