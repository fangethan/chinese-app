# UX and infrastructure review (2026-12-10)

## Part 1 · User experience

### What works
- Each exercise screen is clear: one task, big characters, ▶ / 🐢 / Speak, honest feedback.
- Strictness, conversations, stories, review and shadowing are all there.

### What holds it back
1. **No "what next".** Home is one long list: calibrate banner, Look it up card, three text links, review card, weak-spot card, then every lesson of every stage. After Stage 0 the next lesson sits below ten finished rows. A learner has to hunt for their next step every day.
2. **Everything looks equally important.** Four bordered cards with the same weight; review (the daily habit) looks like the calibrate tip.
3. **Features hidden in text links.** Shadowing, Free practice and Settings are small orange words; Look it up is both a card and an emoji in the header.
4. **No sense of progress.** No per-stage progress, no count of words known; finished stages never fold away.
5. **Lesson end is a dead end.** "Unit complete ✓ / Back to the lesson": no stats, no "next lesson".

### Changes (all JavaScript, so they reach the phone as an over-the-air update)
1. **Tab bar** (iOS-standard, Expo Router Tabs): **Learn · Practice · Look it up · Settings.** Practice gathers Daily review (with due count), Shadowing, Weak spots and Free practice.
2. **Learn tab redesigned around one clear next step:**
   - **Up next** card: the one thing to do now (continue the lesson in progress → next lesson → the stage's story or test), with its stage progress.
   - **Today** chip: "Review · N due" when anything is due.
   - Calibrate becomes a compact tip until done.
   - **Stages fold:** the current stage open; finished stages one line with ✓ and a progress bar (tap to open); locked stages one line saying what opens them.
   - A small summary: lessons done and words learned per language.
3. **Lesson finish screen:** words learned, how many first try, what's coming back sooner, and **Next lesson** straight away.

## Part 2 · Infrastructure

### Current state
| Area | Today | Risk |
|---|---|---|
| CI | None. Tests, typecheck and lint run only when run by hand | Broken code can be pushed (it nearly was once) |
| Gates | Manual "run tests then push" | Depends on remembering |
| Content | JSON built from `content-src/` by hand | JSON and sources can drift apart |
| Delivery | `install:phone`, `updates:publish` by hand | Publishing untested code to the phone |
| Update server | Runs only while a terminal is open | Phone silently gets nothing after a reboot |
| Observability | None. 0 logs, 23 silent `catch`es | Can't see what dictation heard, voice failures or crashes on the phone; the biggest open question (dictation accuracy) is invisible |
| Health | No checks | Tailscale off, key missing, server down, phone needing reinstall: all silent |
| Free signing | Expires every 7 days, nothing warns | App stops opening without warning |

Constraints: $0, no new accounts, nothing personal in the public repo, private data stays on the devices.

### Changes
1. **CI (GitHub Actions, free for public repos):** on every push and pull request: install, typecheck, lint, tests, and a content check (rebuilding the lessons from `content-src/` must change nothing).
2. **Local gates:** `npm run verify` (the same checks), and a **pre-push hook** that runs it, so failing code can't be pushed.
3. **Release:** `npm run release` = verify, then publish a signed update. Refuses with uncommitted changes.
4. **Update server as a background service** (launchd): starts at login, restarts if it stops, logs to `~/Library/Logs/Sheng/`. Plus a `/health` check.
5. **`npm run doctor`:** checks Node, Tailscale, signing key, server, CocoaPods, and whether the phone needs reinstalling.
6. **On-device diagnostics (private):** a small rolling log on the phone of what dictation heard vs expected, voice and recording failures, updates and crashes; a friendly error screen instead of a crash; **Settings → Diagnostics** with a summary, recent dictation mismatches, and **Share report** (only when you tap it).
7. **Install-date warning:** the app knows when it was installed and warns 2 days before the 7-day signing expiry.
