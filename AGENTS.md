This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Workflow (required)

All changes go through a feature branch and a pull request; never commit or push to `master` directly.
Follow `CONTRIBUTING.md`: branch → small commits (stage files by name, never `git add .`) → push → `gh pr create`
→ CI, CodeQL, dependency review and the Claude review pass → squash-merge → `npm run release` from `master`.

The Claude review is the external reviewer. Don't merge until every comment it makes is addressed and its thread
resolved (GitHub enforces resolved threads): fix the valid ones on the same branch (the review re-runs on every
push); for one that isn't valid, reply on that thread explaining why, then resolve it. A "❌ Needs changes" verdict
also blocks the merge.

## Code standard

Simplicity comes first. Both the author and the Claude review hold every change to this:

- **Reuse before writing.** Look for an existing component, hook or helper (`src/ui`, `src/state`, `src/speech`,
  `src/lookup`, …) and use or extend it. Never add a near-copy of code that already exists.
- **Smallest change that works.** No options, abstractions, files or settings "for later". Remove code the change
  makes dead. Touch only what the change needs.
- **No new dependency** when Expo, React Native or existing code already does the job.
- **Efficient on the phone.** No repeated work in render, needless re-renders, unbounded storage, or large data
  (the dictionaries) processed on every call.
- **Secure and private.** Nothing about the learner leaves the phone; no secrets or personal details in the repo.
- **Tested.** New behaviour has a test that fails without the change.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
