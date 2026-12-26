# Chinese Speaking App — Design

*Working name: "Sheng" (声, "sound/tone"). Date: 2026-12-05. Status: draft for approval.*

## 1. Intent and the why

A personal, speaking-first app for learning **Mandarin and Cantonese side by side**, built for one user (the author). Its structure is modelled on HelloChinese's step-by-step, bite-sized lessons for beginners, but its purpose is real conversational ability, not a game.

The motivating complaint: apps like Duolingo turn into streak-chasing and multiple-choice tapping, and you don't actually learn to speak. This app should make the user **say things out loud, find out exactly what they got wrong, and keep old material alive** until it sticks.

Success = after working through the stages, the user can hold basic spoken conversations in both languages, with tones good enough to be understood.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Speaking practice: record yourself, play it back, get a pronunciation score.
- **Tone feedback with a spoken correction.** When a syllable is wrong, highlight it, show the user's pitch line against the correct shape, and play audio such as: *"Not quite. 妈 should be first tone, high and flat: mā. You said mǎ."*
- **Shadowing.** Play a native clip, record yourself immediately after, play both back to back with pitch lines overlaid.
- **Stage tests** at the end of each stage; pass to unlock the next.
- **Spaced review.** Everything learned in passed stages keeps coming back on a schedule, just before it would be forgotten.
- **Quick translate.** A search bar reachable from every screen: type English (or Chinese), get characters, romanisation, audio for both languages, and a button to add it to the review deck.
- Mandarin/Cantonese switch, each with its own course and review queue, plus a "compare" view showing a word in both languages.
- Content for **Stage 0 (Sounds & tones) and Stage 1 (Survival)** in both languages.

**Non-goals (v1)**
- Character reading/writing track (planned for later; speaking comes first).
- Stages 2–6 content (added incrementally after v1).
- Accounts, cloud sync, multiple users, app store release.
- Free-form AI conversation partner (possible later).

**Anti-goals (would make it a failure even if it works)**
- Marking the user correct when they said it wrong. Feedback must be strict and specific.
- XP, streaks, leagues, hearts, or any reward loop that replaces learning.
- Exercises that are mostly recognition (tapping tiles). Production — speaking, recalling — is the default.
- Any path that can bill the user's card.

## 3. Constraints

- **React Native**, single user, runs on the user's own phone.
- **$0 cost.** All cloud services on Azure **free tier (F0)** only, which stops at the monthly cap rather than billing:
  - Speech: ~5 audio hours/month recognition + pronunciation assessment; ~0.5M characters/month neural voices.
  - Translator: ~2M characters/month.
  - Expected use is far below these caps.
- Azure keys are entered by the user in the app's Settings and kept in the phone's secure storage — never written into source code or committed.
- Tone checking must work **without internet**. Lessons and reviews must work offline. Azure-backed features (sound scoring, translate, new voice audio) need internet and must degrade gracefully when offline or over quota.
- Simplified characters for Mandarin; Traditional characters for Cantonese. Pinyin for Mandarin; Jyutping for Cantonese.

## 4. Approaches considered

| | What it is | Trade-off |
|---|---|---|
| **A. On-phone tone checking + Azure free tier (chosen)** | Phone analyses pitch for tones; Azure scores sounds, provides native voices and translation | Best feedback and voices, $0 on F0; needs a card to sign up and internet for sound scoring |
| B. Everything on the phone | Whisper or Apple recognition, phone voices, offline dictionaries | $0 with no card, fully offline; recognisers "guess what you meant" so they pass mistakes, weak Cantonese, synthetic voices |
| C. Google Cloud | Google recognition, voices, translate | No pronunciation scoring at all |

**User picked A**, after weighing cost. Known caveat: Azure pronunciation assessment is confirmed for Mandarin (zh-CN) but **not confirmed for Cantonese (zh-HK)**. If it is unavailable, Cantonese sound checking falls back to "recognise and compare" (see §6.3), while Cantonese tone checking is unaffected because it runs on the phone.

## 5. Learning path (full roadmap; v1 builds Stages 0–1)

| Stage | Goal | Content | Stage test |
|---|---|---|---|
| 0. Sounds | Hear and say every sound | Mandarin: pinyin initials/finals, 4 tones + neutral, tone sandhi (3-3, 一, 不), tone pairs. Cantonese: Jyutping initials/finals, 6 tones, entering tones (-p/-t/-k) | Say 20 words, half from memory, scored |
| 1. Survival (HSK1-ish, ~150 words) | Basic exchanges | Greetings, numbers, dates/time, family, "I want / have / am", yes/no questions | Introduce yourself aloud; understand a slow dialogue |
| 2. Everyday (HSK2) | Daily errands | Shopping, food, directions, transport, aspect markers, measure words, comparisons | Role-play ordering food |
| 3. Conversational (HSK3) | Sustain casual chat | Hobbies, plans, travel, complements, connectives | 2-minute conversation |
| 4. Independent (HSK4) | Opinions and stories | Narration, opinions, idioms, passive | Describe a picture/story |
| 5. Fluent (HSK5) | Native-speed media | News, podcasts, register, chengyu | Unscripted listening; argue a position |
| 6. Advanced (HSK6+) | Near-native nuance | Specialised vocab, written style, humour | Open conversation |

Cantonese follows the same stage shape with Cantonese-specific vocabulary (e.g. 係 hai6 vs 是 shì, 唔該 m4 goi1 vs 谢谢 xièxie), since there is no HSK equivalent.

### Course outline by lesson (approved 2026-12-08; Stages 2–6 may be refined when built)

- **Stage 0 Sounds.** Mandarin (10): four tones on ma; tones 1&4; tones 2&3; neutral tone; b p m f d t n l; g k h j q x; zh ch sh r vs z c s; finals incl. ü, -n/-ng; tone pairs; tone changes. Cantonese (8, after placement): six tones on si; level tones 1/3/6; rising 2/5; low falling 4; entering -p/-t/-k; n/l and ng-; gw/kw; tone pairs.
- **Stage 1 Survival (15).** Greetings; me & you; numbers 1–10; numbers to 99 & prices; questions; family; countries & languages; want/have; food & drink; time; days & dates; where is…; likes; dialogue: introduce yourself; dialogue: order a drink/snack.
- **Stage 2 Everyday (~15).** Shopping & paying; clothes & colours; restaurant; cooking & ingredients; directions; transport; weather; doctor; daily routine; phone & messaging; hotels & bookings; measure words; comparisons; past actions (了/過); dialogue: a day out.
- **Stage 3 Conversational (~15).** Hobbies & sport; plans & invitations; travel stories; work & study; friends & dating; feelings; renting & home; festivals; food culture; complaining & apologising; connectives; telling a story in order; polite requests; phone calls; 2-minute chat.
- **Stage 4 Independent (~15).** Opinions; advice; job interviews; money & banking; technology; health & lifestyle; environment; describing people; retelling a film/book; idioms; the passive; family & generations; news basics; debate; picture description.
- **Stage 5 Fluent (~15).** News; TV & podcasts at native speed; business meetings; formal vs casual register; chengyu; humour & slang; regional accents; negotiating; presentations; arguing a position.
- **Stage 6 Advanced.** Specialised topics (medicine, law, tech); written vs spoken style; poetry & classic sayings; jokes & wordplay; open conversation.
- **Cantonese** follows the same themes with Cantonese vocabulary and Hong Kong life (yum cha, MTR, cha chaan teng), and sentence-final particles (啦 喎 囉) from Stage 2.

Each stage is a sequence of **units** (~5–10 min each). A unit mixes these exercise types, weighted toward production:
1. **Listen & tone ID** — hear a syllable/word, pick its tone(s). (Stage 0 heavy; recognition is allowed here because ear training must precede speaking.)
2. **Say it** — see meaning + romanisation (+ characters), hear the model, say it, get scored with tone feedback.
3. **Recall & say** — see English only, say the Chinese. No model audio until after the attempt.
4. **Shadowing** — play a phrase/short dialogue line, repeat immediately, compare.
5. **Dialogue role-play** — a short scripted conversation; the app speaks one side, the user speaks the other.
6. **Listening comprehension** — hear a line, answer a meaning question.

## 6. How it works

### 6.1 App structure (screens)
- **Home** — Mandarin/Cantonese switch; "Reviews due today (n)"; "Continue: Stage X, Unit Y"; stage map.
- **Unit player** — runs a unit's exercises one after another.
- **Speak feedback panel** (shared by Say it / Recall / Shadowing / Role-play) — record button, play-my-recording, play-model, per-syllable result row (green/red), pitch-line chart (user vs target), spoken correction auto-plays on error, "try again".
- **Shadowing** — also available as a standalone practice mode over any learned phrase.
- **Review** — today's due items, presented as Recall & say (production-first).
- **Stage test** — fixed-length test; pass mark (builder's call, suggested 80%) unlocks the next stage; failed items get pushed into review.
- **Translate** — global search sheet (button on every screen). Results show characters, romanisation, model audio in both languages, "add to review".
- **Compare** — one word/phrase in Mandarin and Cantonese side by side.
- **Settings** — Azure keys and region, voice choices, "check my Azure connection", usage this month (counted locally), voice range calibration.

### 6.2 Tone checking (on the phone, offline)
- Record mono WAV at 16 kHz.
- Extract the pitch contour (e.g. YIN algorithm) from the raw audio.
- **Split into syllables**: use Azure's per-word/syllable timestamps when online; offline, split on voiced segments and energy dips, guided by the expected syllable count.
- **Normalise to the user's voice** (semitones relative to their own range). A one-time **calibration** in Settings (say a few reference syllables high/low) sets the range; this matters most for Cantonese, whose three level tones differ only by height.
- **Classify** each syllable's contour against expected tone shapes:
  - Mandarin: 1 high-level, 2 rising, 3 low-dipping (often just low in context), 4 falling, neutral short.
  - Cantonese: 1 high-level (55), 2 high-rising (25), 3 mid-level (33), 4 low-falling (21), 5 low-rising (23), 6 low-level (22).
- Expected tones account for **sandhi** (Mandarin 3+3 → 2+3; 一 and 不 changes), so a correct sandhi is not marked wrong. Three or more 3rd tones in a row (我很好) pass said either normal way, 2-2-3 or 3-2-3.
- **What counts as right (2026-12-27):** every syllable right; or, when the recognizer heard every word right, at most one tone in three off (shown as a tip). Words of one or two syllables get no allowance: there the tone tells words apart.
- Output per syllable: expected tone, detected tone, confidence, the two contours for the chart.

### 6.3 Sound checking (Azure, online)
- Mandarin: Azure Speech **pronunciation assessment** (REST, short audio, reference text) → accuracy per word/syllable/phoneme + timestamps.
- Cantonese: use pronunciation assessment for zh-HK if Azure supports it; otherwise run recognition and compare the recognised text/Jyutping to the expected, flagging mismatched syllables.
- If offline or over quota: show tone results only and say sound checking is unavailable right now.

### 6.4 Feedback and spoken corrections
- Combine tone result + sound result into a per-syllable verdict and an overall score.
- On any error, build a correction line naming the worst problem first (tone errors take priority over minor sound errors) and play it:
  *"Not quite. 妈 should be first tone, high and flat: mā. You said mǎ."*
  Spoken with Azure neural voices (English narrator voice + Chinese voice for the target, via SSML). The correct syllable is played in the native voice.
- Correction audio is cached on the phone by its text, so repeats cost nothing and work offline.
- If correction audio can't be generated (offline, uncached), show the same text and play the cached model audio for the target.

### 6.5 Native voices and lesson audio
- All lesson audio (Stages 0–1, both languages) is **generated once by a build-time script** using Azure neural voices (Mandarin: zh-CN voice; Cantonese: zh-HK voice), and bundled with the app, so lessons work offline and don't touch the monthly voice allowance during use.
- Voices for new translate results are generated on demand and cached.

### 6.6 Spaced review
- Every learned item (word, phrase, tone pair) becomes a review card per language.
- Scheduling uses the FSRS algorithm (open-source, e.g. `ts-fsrs`). The grade comes from the speaking result (fail / hard / good / easy mapped from score), not from self-rating.
- Passing a stage doesn't retire its items; they keep coming back on schedule. Stage test failures feed straight back into review.
- Items added from Translate join the review queue too.

### 6.7 Translate
- Azure Translator (F0): English ↔ Simplified Chinese (`zh-Hans`) and English ↔ Cantonese (`yue`).
- Romanisation: pinyin via a pinyin library (e.g. `pinyin-pro`); Jyutping via a Jyutping library/dictionary (e.g. CC-Canto-based).
- Offline: fall back to a bundled word dictionary (CC-CEDICT / CC-Canto) for single-word lookups.

### 6.8 Data
- (Superseded: everything is stored with AsyncStorage on the phone, see 7o.) All progress on the phone in SQLite: progress per stage/unit, review cards and FSRS state, attempt history (score, per-syllable verdicts, date — recordings kept for the last N attempts so the user can replay), cached audio index, monthly usage counters.
- Course content lives as versioned JSON files per language in the app bundle (stages → units → exercises → items with characters, romanisation, tones, English, audio file).

## 7. How-it-gets-made decisions

- **Framework:** React Native with Expo (development build, TypeScript). *Builder's call within this.*
- **Azure:** Speech + Translator on F0 only; user creates them and pastes keys into Settings. The setup guide in the repo must tell the user to pick **Free F0** and set a $1 budget alert.
- **Storage:** on-device only (SQLite + secure storage for keys).
- **Device: iPhone only.** Installed from the user's Mac via Xcode with a free Apple ID (*builder's call, to keep $0*): the install expires after 7 days and is re-installed weekly with one command. The README must document this. Android is not targeted.
- **Audio on iOS:** record 16 kHz mono linear-PCM WAV; pitch analysis can run in TypeScript on the decoded samples (clips are a few seconds), so no custom native module is required unless profiling shows it's too slow.

## 7a. Who the learner is

- **Cantonese: some prior knowledge** (the user knows some Cantonese). Cantonese Stage 0 starts with a short **placement check** — a tone-ID and say-it diagnostic across all 6 tones and common sounds. Tones/sounds the user already gets right are fast-tracked (one confirmation drill); weak ones get the full drills. Cantonese Stage 1 vocab the user already knows can be "tested out" by passing a speaking check on it, which marks those items learned and sends them to review.
- **Mandarin: true beginner.** Full Stage 0 and Stage 1.
- The compare view is especially useful here: anchor new Mandarin words to Cantonese the user knows.

## 7b. Scoring policies (builder's calls, user may override)

- **"Unsure" never counts as correct.** A low-confidence tone result asks the user to try again and is left out of the score for that attempt, so the app can't falsely pass a mistake.
- **Stage tests require internet**, so both tones and sounds are scored.
- **Offline reviews still update the schedule**, but a tone-only result is capped below the top grade ("easy"), so those items return sooner.

## 7c. Content accuracy

- No native-speaker reviewer is available by default. Every item's characters, romanisation and tones are checked by script against open dictionaries — **CC-CEDICT** (Mandarin) and **words.hk / CC-Canto** (Cantonese). Any mismatch or item missing from the dictionary is flagged in a review list rather than shipped silently.
- Mandarin Stage 1 vocab is drawn from the official HSK 1 list.

## 7d. Strict checking and repetition (decided 2026-12-07)

**Why:** feedback from another learner on HelloChinese and Duolingo: repetition across days is what works; their voice recognition is "too lenient with mispronunciation, so might as well get rid of it". Sheng must be the app whose checking can be trusted, and it must make repetition the core.

**Online = strict.**
- A syllable passes only if the tone is correct **and** its sound accuracy is at least `SOUND_PASS` (starts at **80**, up from 60) **and** Azure reports no error (no omission, insertion or mispronunciation).
- Any syllable that can't be judged → "try again", never a pass.
- **Cantonese:** if Azure pronunciation assessment rejects `zh-HK`, fall back to Azure speech-to-text: transcribe the attempt and require the recognised characters to match the item exactly. That's still a sound check, just not per syllable. If neither works, Cantonese is treated as "sounds not checked" (below).

**Offline (or sounds otherwise not checked) = lenient, with a warning.**
- Only tones are judged. A result is never shown as a full pass (✓); it is labelled **"Tones only · sounds not checked"**.
- **Pop-up warning** the first time in a session that an attempt is graded without a sound check: "No internet, so Sheng can only check your tones, not your sounds. This could be a false pass." After that, the label alone, so the pop-up doesn't repeat every attempt.
- Offline passes count as lower grades in spaced review (already in 7b), so those items return sooner.
- Missing Azure key gets its own message ("add your key in Settings"), not "offline".

**Strictness test (how we prove it).**
- A set of the user's own recordings of deliberate mistakes (wrong tone, wrong initial such as z/zh, wrong final, dropped syllable) plus careful correct attempts, kept outside the public repo (they are the user's voice).
- A test runs every recording through the same scoring: every mistake must fail, every correct attempt must pass. `SOUND_PASS` and tone thresholds are tuned against it. Tests that need Azure skip when no key is present.

**Fairer marking (2026-12-27).** A native speaker's own recordings got every tone "right" in only 68% of 887 words, so good attempts were being failed. With the rules below it's 85–88%.
- A Mandarin 4th tone only has to fall and a 2nd only has to rise, whatever height it starts from: inside a word that depends on where the last tone ended. On its own a 2nd tone must rise further, and drop only a little first; a 3rd tone drops as well.
- The pitch reading is cleaned up first. A moment read an octave off (in almost half of the native words) is put back, and the faint sound left after a word isn't voice (faint next to the loudest moment, so a soft voice is heard as well as a loud one). A 4th tone that turns creaky at the bottom still counts.
- **Sounds.** The sound check hears only 66% of the native speaker's single syllables exactly right (92% of two-syllable words). So a sound that is only close, with the right consonant or the right vowel, counts too, in up to half of a phrase, with a tip to listen again. That makes it 94% and 97%, while a completely different word passes 6% of the time (0.2% with two syllables). Words the check spells out in pinyin ("wenping" for 文凭) are read as sounds. In Cantonese n and l count as one sound, as most of Hong Kong says them: the check hears a third of n- words with an l.
- **Cantonese.** Measured with a natural-sounding computer voice trained on Hong Kong speakers' recordings, as there were no recordings of a person to use. For a learner who has calibrated, it got every tone right in only 43% of two-syllable words and 23% of longer phrases: tones wander, and nobody speaks just as high as when they calibrated. So a tone is judged at the height of the rest of the phrase, and is wrong only when another fits better by 1.4 steps of the 1–5 scale. Now it's 89% and 61%, and tones two steps or more apart (1 and 6, 2 and 4) are still told apart; neighbours (3 and 6, 2 and 5) aren't. Before calibrating, only which way a tone goes is judged.
- **A voice with no tune isn't let through.** A rising tone has to go up by at least 1 semitone, a Mandarin 4th down by as much, and a Cantonese 3rd, 4th or 6th can't climb more than 4: the Mandarin recordings and the Cantonese voice keep to that. Without this rule, a completely flat voice got 66% of two-syllable Cantonese words and 52% of longer Mandarin phrases fully right; now it's 30% and 5%.
- A phrase where every word was heard right counts, unless every tone was off. The slips are still shown.
- If its tones were too short or quiet to measure, it still counts, and the screen says the tones weren't checked.
- A single syllable still needs its tone: there it's what tells one word from another. A short, sharp 4th tone (0.1 s of voice) is now heard instead of "I didn't hear you".

**Repetition** (Plans 2 and 3, moved ahead of shadowing/translate).
- Inside a lesson a word is done only after it's said correctly several times, spread through the lesson (not back to back).
- Across days, FSRS review (6.6); failures come back sooner.

## 7f. No Azure: Apple's built-in speech (decided 2026-12-07, supersedes the Azure parts of 3, 6.3, 6.5 and 7d)

**Why:** the Azure free account only runs for 30 days unless upgraded to pay-as-you-go, which removes the spending limit. The user needs something free all year, with no account and no card. Anything that can bill is out.

**Native voice and spoken corrections:** the iPhone's own voices via `expo-speech` (AVSpeechSynthesizer). Mandarin `zh-CN` and Cantonese `zh-HK` voices ship with iOS; the app picks the best-quality installed voice per language and tells the user how to download better (free) voices if none is found. Works offline.

**Sound checking:** Apple's speech recognizer via `expo-speech-recognition`, run on the WAV Sheng already records (`lang` `zh-CN` / `zh-HK`).
- Strict, same rule as the old Cantonese fallback: the **top** transcript, punctuation stripped, must match the item's characters exactly; a mismatched character fails. Alternatives never rescue a mismatch.
- The recognizer is never told the expected word (no `contextualStrings`), so it can't be nudged into hearing what we want.
- A failed match shows "Heard as X", so a same-sounding character is visible.
- Needs internet unless the phone has the language downloaded for on-device dictation. When it can't run (offline, permission denied, language unavailable), the result is "tones only" with the once-per-session false-pass warning, exactly as 7d.
- Audio may be sent to Apple for recognition when on-device isn't available; no account is involved.

**Tone checking:** unchanged (on the phone).

**Removed:** Azure Speech, the Settings key screen, `expo-secure-store`, the key-based Jest online run.

**Strictness test:** recognition only runs on the phone, so the online part moves into the app: a dev-only screen replays saved recordings through the real pipeline and lists any mistake that slipped through or careful attempt that was failed. The Jest harness keeps checking tones.

## 7g. Lessons, Stages 0–1 (decided 2026-12-08)

**Why:** move from a fixed practice list to a path from complete beginner upward, built around repetition (in a unit and, with Plan 3, across days).

**Units (~5–10 min).** Each unit teaches a handful of items (words, syllables or phrases) through these steps, in order:
1. **Say it** — model voice, then say it, scored.
2. **Recall it** — English only, say the Chinese; model plays after the attempt. Stuck? **💡 Hint** shows the word and its
   sounds first (2026-12-27): it still counts in a lesson, but in Daily review the word comes back sooner. No hints in tests.
3. **Shadow it** — a phrase plays, repeat straight away.
4. **Use it** — mini-dialogue: Sheng speaks one side, the learner the other (Stage 1).

**Shorter lessons (decided 2026-12-27):** a first lesson was 36 questions, too many. Hear it (pick the tone) and the second Say it are gone, leaving about 20; Daily review does the later repetition. The stage test uses Recall it in place of Hear it.

**Repetition rule:** each item gets **2 questions** (Say it, then Recall it, at least two other exercises between them). Continue always moves on, right or wrong (2026-12-27: words popping back up after Continue was frustrating); a word missed on Recall it is flagged and comes back in Daily review. A tones-only pass (sounds not checked) counts but is marked, consistent with 7d.

**Progress:** units unlock in order; a stage test unlocks when every unit in the stage is done; the next stage unlocks at **80%** on the test. Failed test items are flagged for review (Plan 3). Stored on the phone.

**Mandarin Stage 0 (Sounds), 10 units:** the 4 tones on *ma*; tones 1 & 4; tones 2 & 3; neutral tone; b p m f d t n l; g k h j q x; zh ch sh r vs z c s; finals incl. ü and -n/-ng; tone pairs (20 combinations); tone changes (3+3, 一, 不). Stage test: say 20 words, half of them from memory.

**Mandarin Stage 1 (Survival, ~150 words), 15 units:** greetings; me & you (我 你 是 叫 名字); numbers 1–10; numbers to 99 & prices; questions (吗 什么 谁); family; countries & languages (我会说广东话); want/have (要 有 没有); food & drink; time; days & dates; where (在哪儿); likes (喜欢); dialogue: introduce yourself; dialogue: ordering. Stage test: introduce yourself aloud.

**Cantonese:** same stages and themes side by side, Cantonese vocabulary. Stage 0 opens with a **placement check** (each of the 6 tones, entering tones -p/-t/-k, n/l and ng-): units whose sounds the learner already gets right are marked done (fast-tracked). Stage 1 words already known can be tested out by a speaking check.

**Content correctness:** every item's romanisation is checked automatically — Mandarin against `pinyin-pro`, Cantonese against an open Jyutping dictionary — and the build fails on any mismatch. Characters shown with pinyin/Jyutping; reading/writing practice comes later.

**Builder's calls:** item choice per unit, unit wording, stage test length (~20 items), exercise layouts.

## 7h. Look it up (decided 2026-12-08; replaces 6.7 Translate)

**Why:** in real life the learner needs a word or phrase on the spot ("what's porridge?") or has to read Chinese in front of them (a menu). Free, no account, works offline as far as possible.

**Approach (C, chosen by the user):** built-in dictionaries for words, Apple's on-device translator for anything longer.
- **Dictionaries (offline):** CC-CEDICT for Mandarin (CC BY-SA 4.0, ~125k entries); CC-Canto and its CEDICT Jyutping readings for Cantonese (CC BY-SA 3.0). Jyutping comes from the lessons first, then a short hand-checked list (`src/lookup/cantoneseWords.ts`), then `to-jyutping` for the words it knows, then those readings; a sentence is read whole by `to-jyutping`, which is taught the lessons' words. Credited in Settings. words.hk is excluded (non-commercial licence). Readings missing from CC-Canto fall back to `to-jyutping`.
- **Translator:** Apple Translation framework (on-device, free; iOS 18+; models download once on request, then offline). Via `expo-translate-text` (MIT); if it can't be used on SDK 58, a small local Expo module doing the same. Not available in the simulator. The user's iPhone runs **iOS 27**, so sentence translation is available; minimum supported iOS 18 (older: word lookup and photo reading still work, sentence translation hidden). iOS 27 adds Cantonese to Apple Translate: the app asks the framework at runtime whether Cantonese is available and uses it for the Cantonese side of sentences; otherwise it shows Traditional written Chinese labelled **written**. Spoken Cantonese words always come from CC-Canto.
- **Photo text (OCR):** Apple Vision text recognition with Chinese (Simplified + Traditional) and English, on-device, through a small local Expo module. Photo from camera or library via `expo-image-picker`.

**The page** (reachable from the home screen and a header button on every screen):
- **Search box.** English in → dictionary results, best first: an exact gloss match first, common words before rare ones, short before long. Each result shows both languages side by side with the English:
  - **Mandarin:** the CC-CEDICT word (Simplified) with pinyin.
  - **Cantonese (user's choice, 2026-12-08): the spoken word** from CC-Canto's English glosses (e.g. "what" → 乜嘢 mat1 je5). If CC-Canto has no match, the Mandarin word in Traditional characters with its Jyutping, labelled **written** unless the Cantonese lessons teach it (茶, 朋友).
- **Several words or no dictionary hit** → Apple translation into Chinese, plus a word-by-word breakdown of the Chinese.
- **Chinese typed in** → breakdown + English translation.
- **📷 Photo** → recognised lines listed; tap a line → breakdown (characters, pinyin, Jyutping, meaning per word) + full English translation. Built for menus.
- **On every result:** ▶ Mandarin, ▶ Cantonese, 🐢 slow, **Practise saying it** (the scored Speak panel), ⭐ **save to My words** (a saved list on the page; feeding lessons and review comes later).
- **Offline:** dictionary and photo reading always work; translation works once its language model is downloaded, otherwise the page says so and still shows the dictionary breakdown.
- **Practise saying it (builder's call, 2026-12-08):** offered on dictionary words and short phrases (up to 6 characters) only; longer translations and photo lines are listen-only, because the scorer can't split long free text reliably. Cantonese practice only on words with a Cantonese dictionary entry or taught in the lessons (real spoken words), never on written-Chinese translations. Practises the language the result is shown in.

## 7i. Weak-spot drills (decided 2026-12-08)

**Why:** practise exactly what the learner gets wrong, instead of what a fixed course assumes.
- **Tracking:** every graded attempt (lessons, tests, free practice, Look it up) records mistakes per language: **tone confusions** (expected tone → tone heard, e.g. "3 → 2") and **sound confusions** (initial or final expected vs heard, worked out by comparing the readings of the expected and recognised characters, e.g. "zh → z", "n → l"). One syllable on its own records no sound confusion: the check mishears a third of a native speaker's (7d). A correct attempt on the same target slowly reduces its count, so fixed habits fade out.
- **Counting (builder's call):** per confusion type, not per word. Each mistake adds 1; a correct attempt that contains the target (e.g. any tone 3 said correctly) takes off 0.5; the card shows while a confusion's current count is 2 or more.
- **Words (builder's call):** drills use course items only (preferring units already reached); the card appears only when at least 3 items contain the weak spot. More drill material arrives with Stage 1.
- **Drill:** a **Practise my weak spots** card on the home screen when a confusion has happened at least twice. It builds a ~5-minute unit (Say it, Recall it with the normal repetition rules) from words containing the top 1–2 weak spots, preferring words from units already reached, plus minimal pairs where the course has them. The card shows the weak spots in plain words ("tone 3 often comes out as tone 2").

## 7j. Slow voice (decided 2026-12-08)

A 🐢 button next to every ▶ native voice (Speak panel, Look it up) plays it at about 0.6× speed with the same built-in voice.

## 7k. Answer it your way (decided 2026-12-08)

**Why:** survey of a Duolingo learner: speaking and listening around everyday conversation helps most, and answering a question is best "because I have to think"; repeating is good too. Sheng's Use it step told the learner what to say in English, which is translation, not thinking.

**What:** in Use it conversations (Stage 1 on), some "you" lines are open: the other person asks, and the learner answers truthfully in their own way.
- **The app never judges whether an answer makes sense.** Each open line has a fixed list of accepted answers, written as patterns with slots filled from word lists (我是{country}人, 我喜欢{activity}, 有 / 没有 …). Every generated answer is dictionary-checked like any other item.
- **Checking:** the recognizer transcribes without being told the answers (as 7f). An exact match with an accepted answer (spelling variants as 7f/transcript rules) is then graded strictly on tones against that answer. An attempt that is clearly one of the answers but has one wrong character (answers of 3+ characters only) is graded against that answer and fails as usual; the screen shows "I heard …" and "Checked against …", never "You said" for an answer that wasn't said. A sound that's only close counts, as in 7d. (Tightened after review: a looser rule turned 我有 into an attempt at 没有.) Anything else is "not an answer I can check", shows what was heard and example answers, and counts as try-again (three try-agains = wrong, as everywhere).
- **Risk accepted:** a correct answer not on the list is a false fail, never a false pass. Lists are kept generous; questions are chosen with naturally limited answers.
- **Offline:** without a transcript the app can't tell which answer was chosen, so the line switches to the example answer (tones only, with the usual warning).
- **Screen:** the question (▶ 🐢), "Answer your way", a 💡 Ideas button showing a pattern and a few examples, then "You said: …".
- Stage tests keep guided lines only.

## 7l. Storytime (decided 2026-12-08)

**Why:** the same learner liked "storytime" listening exercises.
- One or two short stories per stage from Stage 1, using that stage's words (a few new words allowed, with English). Unlocked when the stage's units are done, next to the stage test.
- **Listen:** the story plays sentence by sentence in the built-in voice (▶, 🐢), characters hidden until "Show words", English per sentence on tap.
- **Questions:** spoken comprehension questions answered aloud, checked exactly like 7k (the accepted list holds the correct facts: 他住在北京 / 住在北京 / 在北京 / 北京). Score shown; finishing marks the story done. No 💡 Ideas or example answers on story questions: they would give the answer away.

## 7m. Resume, lesson page, repeat a part (decided 2026-12-08)

**Why:** the user wants progress remembered and to be able to go back or repeat a lesson or a part of it.
- **Resume:** a lesson in progress is saved on the phone after every answer; reopening offers "Continue where you left off" or "Start again". A saved lesson whose content changed since is discarded.
- **Lesson page:** tapping a lesson shows its parts first: Continue / Start (again), its words and phrases (tap one to practise it alone, as often as you like), and "Practise the conversation" (Use it only). Practising a part never changes a finished lesson.
- **Previous:** during a lesson, ◀ Previous shows the last exercise's word again to hear and try once more, for practice only; its result stays as it was.

## 7o. Daily review (decided 2026-12-09; builder's calls on top of 6.6)

- **Library:** `ts-fsrs` (MIT), day-based (short-term learning steps off), fuzz on.
- **Storage:** AsyncStorage per language (`review.<lang>`), not SQLite: a few hundred cards; SQLite would add a native module for no gain now.
- **Deck:** words and phrases of done units (finished, or skipped by placement or test-out), plus items set aside as struggling, stage-test misses, and ⭐ My words of up to 6 characters. Conversation lines and story sentences aren't cards.
- **First sight:** a newly learned item is scheduled as if answered "Good" that day; struggling and test-missed items are due now.
- **Grades from speaking:** wrong (or three try-agains) → Again; pass with sounds not checked (offline) → Hard; pass with sounds checked → Good; first-try score 100 → Easy.
- **Session:** up to 20 due cards, oldest first, each asked once as Recall it (English → say it); a miss is graded once. "Review more" while more are due.
- **Home:** "Daily review · N due" per language; "All caught up" when nothing is due.

## 7p. Shadowing mode (decided 2026-12-09; builds on 4 and 97 above)

- **What you shadow:** phrases and conversation lines (both speakers) of lessons you've finished, plus sentences of stories you've finished, in the language you're on. Nothing learned yet → "Finish a lesson first".
- **Flow per line:** the native voice plays once by itself; you repeat straight away (● Speak), graded exactly like Shadow it; then ▶ Both plays the native line and your recording back to back, with the pitch lines drawn together. Next / Previous move through the lines; 🐢 replays slowly.
- **Builder's calls:** recording starts on your tap, not automatically (an automatic start could record the voice itself through the speaker); practice only (no course progress), though mistakes feed weak spots like any attempt; lines in lesson order, with a Shuffle button.
- **Entry:** "Shadowing" next to Free practice on the home screen.

## Dropped

- Streaks / daily goals: dropped by the user for now (2026-12-08).

## Backlog

- **Hear your progress:** keep one recording per word per week; play your first attempt next to your latest.
- Add your own words to lessons and review (the ⭐ list is the start).
- Cantonese → Mandarin bridge tips; hide-romanisation toggle; gentle daily reminder.

## 7e. Build order

1. Plan 1: speaking core (done).
2. Plan 1b: strict checking (7d), done.
3. Plan 1c: replace Azure with Apple built-in speech (7f).
4. Plan 2a: lesson engine (unit player, repetition, progress, stage test) + Stage 0 for both languages + Cantonese placement (7g).
5. Plan 2c: Look it up (7h), weak-spot drills (7i), slow voice (7j) (done).
6. Plan 2b: Stage 1 content for both languages, dialogues, test-out (done 2026-12-08: 15 units each, a Use it conversation per unit, Stage 1 test ends with introducing yourself, Cantonese test-out per unit; builder's calls: 哪里 not 哪儿 and no 儿 in checked lines because the recognizer drops it; a fixed persona 王明 for introductions since a learner's own name can't be checked).
7. Plan 2d: Answer it your way (7k) + Storytime (7l) for Stage 1 (done 2026-12-08: 7 open lines per language, 2 stories per language).
8. Plan 2e: resume, lesson page, repeat a part, previous (7m) (done 2026-12-08).
9. Plan 3: daily review (FSRS, 7o) (done 2026-12-09).
10. Plan 4: Stage 2 · Everyday for both languages (done 2026-12-09; lesson sources in content-src/, built with npm run content:build. The stage test ends with the "a day out" conversation from the approved unit outline, rather than the older table's "role-play ordering food"; the Cantonese particles 啦 喎 囉 㗎 are taught as phrases).
11. Plan 5: shadowing mode (7p) (done 2026-12-09); compare view later.

## 8. Risks

1. **Cantonese tone detection is hard** (three level tones differ only by pitch height). Mitigation: calibration step + speaker-relative normalisation; treat low-confidence results as "unsure" rather than "wrong"; call a tone wrong only when it's clearly another (7d).
2. **Azure pronunciation assessment may not support Cantonese.** Mitigation: recognise-and-compare fallback (§6.3).
3. **Syllable splitting offline** may misalign. Mitigation: use Azure timestamps when available; expected syllable count guides offline splitting.
4. **Content effort.** Writing Stage 0–1 for two languages is real work. Builder drafts it; a script checks it against open dictionaries (§7c) and flags anything uncertain.

## 9. Left to the builder

- Exact library choices (audio recording, charts, pitch algorithm implementation), screen visual design, unit lengths, scoring thresholds and the score → FSRS grade mapping, stage test length, the exact wording/templates of corrections, project folder layout, and testing approach.
