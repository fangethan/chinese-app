# Sheng — Mandarin & Cantonese speaking practice

A personal iPhone app for speaking Mandarin and Cantonese: record yourself, get per-syllable tone and sound feedback, and hear a spoken correction.

Design: [docs/2026-12-05-chinese-speaking-app-design.md](docs/2026-12-05-chinese-speaking-app-design.md)

## Requirements

- macOS with Xcode
- Node 22 (`nvm use` in this folder picks it up from `.nvmrc`)
- An iPhone and a free Apple ID

## 1. Azure (free tier only — never billed)

1. Create a free Azure account at https://azure.microsoft.com/free (a card is required to verify identity).
2. In the portal, create a **Speech** resource:
   - **Pricing tier: Free F0** ← check this carefully. *Standard S0 is billed.*
   - Region: `eastasia` (or any region; note it down).
3. (Later plans) Create a **Translator** resource, also **Free F0**.
4. In **Cost Management → Budgets**, set a budget of **$1** with an email alert, as a safety net.
5. After 30 days Azure asks you to "upgrade" to pay-as-you-go to keep using free services. F0 resources stay free after the upgrade; just don't create anything that isn't F0.

Keys are entered inside the app (Settings) and stored in the iPhone keychain. **Never** put them in this repo.

## 2. Install on your iPhone

```bash
nvm use
export LANG=en_US.UTF-8   # CocoaPods crashes without a UTF-8 locale
npm install               # also applies patches/ (Xcode 26.3 fix for expo-modules-jsi)
npx expo run:ios --device
```

Pick your iPhone when asked. The first time, on the phone, go to **Settings → General → VPN & Device Management** and trust your developer certificate.

**A free Apple ID install expires after 7 days.** When the app stops opening, plug in and rerun `npx expo run:ios --device`. Your progress is kept.

## 3. Development

```bash
npm test            # unit tests
npx tsc --noEmit    # typecheck
npx expo start      # dev server for the installed dev build
```

## 4. Strictness test

Sheng should never pass a mispronunciation. The strictness test proves it with your own voice.

1. In a dev build, practise an item. After the result, tap **Save as correct** for a careful attempt, or **Save as mistake** for a deliberate one (wrong tone, *z* instead of *zh*, a dropped syllable) and say what was wrong, e.g. `said ma3 (tone)`.
2. Copy the recordings to your Mac:
   - Simulator (uses your Mac's microphone): `scripts/pull-strictness.sh`
   - iPhone: Xcode → Window → Devices and Simulators → Sheng → Download Container, then copy `AppData/Documents/strictness/*` into `strictness-fixtures/`.
3. Run it:

   ```bash
   AZURE_SPEECH_KEY=<your key> AZURE_REGION=eastasia npx jest __tests__/strictness
   ```

   Without the two variables it checks tones only. Each failing case is a mistake that slipped through, or a careful attempt that was wrongly failed.

Recordings stay in `strictness-fixtures/`, which is gitignored. Type the key on the command line only; never save it in a file here.
