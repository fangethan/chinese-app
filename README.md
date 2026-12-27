# HoneyTalk — Mandarin & Cantonese speaking practice

A personal app for speaking Mandarin and Cantonese: record yourself, get tone and sound feedback on every syllable, and hear a spoken correction. It runs on iPhone and, as a [web version](#2b-web-version-no-7-day-limit-no-mac-needed), in the browser. Free, no account, and your progress stays on your phone.

(The project's internal name is Sheng, so some commands and folders still use it.)

**What's in it, for both languages**

- **Learn:** about 100 lessons in seven stages, from Sounds (0) and Survival (1) to Advanced (6). They have short spoken conversations (some you answer your own way), Storytime, stage tests, test-out, and a Cantonese placement check. Lessons resume where you left off.
- **Practice:** daily review, weak-spot drills, shadowing, free practice, and scenarios (Restaurant, Taxi, Family dinner).
- **Look it up:** English or Chinese in, both languages out, with pronunciation and voices:
  - a dictionary, and a **phrasebook** of travel and lesson phrases that understands casual typing ("wheres the loo"), both offline;
  - food and drink **orders** as whole sentences in Chinese word order, offline ("one peach oolong milk tea less sugar less ice" → 我要一杯蜜桃乌龙奶茶，少糖、少冰。); the dishes and options it knows are in `src/lookup/orders.ts`;
  - on the iPhone, Apple's translation of any other sentence, and reading Chinese from photos.
  - on the iPhone, an optional second translation to compare with Apple's: Tencent's [Hy-MT3](https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF), run on the phone (Settings → Second translator, 1.35 GB).

Design: [docs/2026-12-05-chinese-speaking-app-design.md](docs/2026-12-05-chinese-speaking-app-design.md)

## Requirements

- macOS with Xcode
- Node 22 (`nvm use` in this folder picks it up from `.nvmrc`)
- An iPhone and a free Apple ID

## 1. Speech: free, built into the iPhone

HoneyTalk needs no account, key or card. Everything it uses is part of iOS:

- **Native voice and spoken corrections:** the iPhone's own Mandarin and Cantonese voices (work offline). For a more natural voice, download one in **Settings → Accessibility → Spoken Content → Voices → Chinese**.
- **Sound checking:** Apple speech recognition. It needs internet unless Chinese dictation is downloaded on the iPhone; without it HoneyTalk checks tones only and says so. The first time, iOS asks to allow **Speech Recognition**.
- **Tone checking:** HoneyTalk's own, fully on the phone.

## 2. Install on your iPhone

```bash
nvm use
export LANG=en_US.UTF-8   # CocoaPods crashes without a UTF-8 locale
npm install               # also applies patches/ (Xcode 26.3 fix for expo-modules-jsi)
npx expo run:ios --device
```

Pick your iPhone when asked. The first time, on the phone, go to **Settings → General → VPN & Device Management** and trust your developer certificate.

**A free Apple ID install expires after 7 days.** When the app stops opening, plug in and rerun `npx expo run:ios --device`. Your progress is kept.

## 2b. Web version (no 7-day limit, no Mac needed)

https://fangethan.github.io/chinese-app/ is the same app in the browser, for when reinstalling isn't possible (e.g. travelling).
In Safari: **Share → Add to Home Screen**, open it from the Home Screen, then **Settings → Download sound checking** once on Wi-Fi.
After that it works offline, and it switches to a new version by itself a few seconds after opening (never during a lesson). Recordings and progress stay on the phone; **Settings → Move your progress** copies progress between the two.

- Sounds are checked by [SenseVoice](https://github.com/modelscope/FunASR) (run on the phone by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)), not Apple.
- **The voices** are sound clips that come with the app, so they play with the phone on silent too (the browser's own voice can stay
  silent on an iPhone). After changing lessons or travel phrases, rebuild them: see `scripts/build-voice.py`.
- **Look it up on the web** has the dictionary (English or Chinese: "milk tea" → 奶茶) and the phrasebook, in both languages.
  It also writes out food and drink orders. For any other sentence it shows similar phrases and what each word means, not a translated sentence.
- Only in the iPhone app: translating any sentence, and reading Chinese from photos (both use Apple features that websites can't).
- Where the web needs different code, a `.web.ts` file sits next to the iPhone one. `npm run web:build` builds it into `dist/`;
  every merge to `master` publishes it (`.github/workflows/web.yml`).

## 3. Development

```bash
npm run verify        # everything CI checks: typecheck, lint, content in sync, all tests
npm run hooks:install # once per clone: run verify before every git push
npm run doctor        # health check: Node, Tailscale, iPhone online, signing key, update server, days left
npx expo start        # dev server for the installed dev build
```

GitHub Actions runs `npm run verify` on every push to `master` and every pull request (`.github/workflows/ci.yml`).
After editing `content-src/*.txt`, run `npm run content:build`; CI fails if the lesson JSON is out of date.
Travel phrases for the phrasebook are in `src/lookup/travelPhrases.ts`; its tests check the words, the readings and that no two phrases clash.

**Diagnostics.** Settings → Diagnostics shows, on the phone only, what speech recognition heard when it differed
from the expected words (never recordings), voice and recording failures, and crashes. **Share report** sends it
as text only when you tap it. Settings also shows when this copy was installed and how many days of the 7-day
free signing are left; the Learn tab warns from day 5.

### Away from home (Tailscale)

Tailscale is a free private network between your own devices (Personal plan, no card). Install it on the Mac (Mac App Store) and the iPhone (App Store), sign in to both with the same account, and turn it on.

**Updates without plugging in (recommended).** The standalone app checks your Mac for new code each time it opens, over Tailscale, and uses it the next time it opens.

1. Once, at home (cable or same Wi-Fi), install the standalone app with updates built in:
   `SHENG_DEVICE="<your iPhone's name>" npm run install:phone`
2. Keep the update server running on the Mac. Either install it as a background service once (starts at login,
   restarts if it stops; logs in `~/Library/Logs/Sheng/`): `npm run updates:service install`, or run it by hand:
   `npm run updates:serve`
3. After changing the code: `npm run release` (refuses uncommitted changes, runs `verify`, then publishes a signed
   update). `npm run updates:publish` publishes without the checks.

Settings → App version shows "Updated from your Mac" once an update is running.

- **Signed:** the first install creates a signing key in `~/.sheng-updates` (outside the repo; keep it private, whoever has it can update the app). The app only accepts updates signed with it, on any network.
- **Native changes are safe:** the app's runtime version is a fingerprint of its native parts. After a native change, the phone isn't offered new code it can't run; `updates:publish` warns you to run step 1 again. So does the 7-day free-signing expiry.
- **Rolling back:** check out the earlier code and publish again (the newest publish always wins).
- Needs CocoaPods 1.13 or newer (`brew install cocoapods`). A plain `npx expo prebuild` turns updates off in the next build; Settings then shows "Built-in (updates off)".

**Dev build over Tailscale (live changes while away):** `npm run start:tailscale`, then open the HoneyTalk dev build on the iPhone and enter the address it prints.

## 4. Strictness test

HoneyTalk accepts a tone that is close enough, but should still catch a wrong tone or sound. The strictness test checks that with your own voice.

1. In a dev build, practise an item. After the result, tap **Save as correct** for a careful attempt, or **Save as mistake** for a deliberate one (wrong tone, *z* instead of *zh*, a dropped syllable) and say what was wrong, e.g. `said ma3 (tone)`.
2. Copy the recordings to your Mac:
   - Simulator (uses your Mac's microphone): `scripts/pull-strictness.sh`
   - iPhone: Xcode → Window → Devices and Simulators → HoneyTalk → Download Container, then copy `AppData/Documents/strictness/*` into `strictness-fixtures/`.
3. Run it:

   ```bash
   npx jest __tests__/strictness
   ```

   This checks tones. Each failing case is a mistake that slipped through, or a careful attempt that was wrongly failed.

4. Sounds are checked by Apple speech recognition, which only runs on the phone. In a dev build, tap **Strictness check (dev)** on the home screen, then **Run on saved recordings**: it replays every saved recording through the real checks and lists any mistake that passed or careful attempt that failed (with what the recognizer heard).

Recordings stay in `strictness-fixtures/`, which is gitignored.

## Third-party data

- **CC-CEDICT** (MDBG), the Mandarin dictionary in Look it up: CC BY-SA 4.0. The adapted copy in
  `assets/dict/` stays under CC BY-SA 4.0, not the app's MIT licence. See `assets/dict/LICENSE.md` for the changes.
- **CC-Canto** and the **CC-CEDICT Cantonese readings** (Pleco Software), spoken Cantonese words and readings in Look
  it up: CC BY-SA 3.0. The adapted copies in `assets/dict/` stay under CC BY-SA 3.0; see `assets/dict/LICENSE.md`.
  Rebuild with `node scripts/build-cantonese-dict.mjs <folder with the unzipped downloads>`.
- **Audio-CMN** (Chen Wang, Yue Tan, Nicolas Vion, Hugo Pierre Lopez), recorded Mandarin words and syllables for the web
  version: CC BY-SA 4.0, and so is `assets/voice/mandarin.voice`. The rest of that voice is made with **Kokoro-82M v1.1-zh**
  (hexgrad, Apache-2.0), and the Cantonese voice with **hk-cantonese-cc0** for Qwen3-TTS (Apache-2.0). See `assets/voice/LICENSE.md`.
- **to-jyutping** (BSD-2-Clause) for Cantonese readings.
