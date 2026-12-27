# Voice clips

The web version's voice, made by `scripts/build-voice.py` and `scripts/speak-cantonese.py`. `*.voice` is one mp3 of every
clip in a row; `*.dict` (JSON) says which bytes are which text.

- **Mandarin lesson words and sentences, travel phrases, orders, the English corrections and letters** are made with
  **Kokoro-82M v1.1-zh** (hexgrad, https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh, Apache-2.0).
- **Single Mandarin characters and other dictionary words** are recordings from **Audio-CMN**
  (https://github.com/hugolpz/audio-cmn/), 2015, Chen Wang, Yue Tan, Nicolas Vion, Hugo Pierre Lopez, licensed under
  **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/). Changes: silence trimmed, loudness evened,
  compressed, and some light tones (子 in 帽子) made from the first half of the third tone. `mandarin.voice` is shared
  under the same licence, not the app's MIT licence.
- **Everything in Cantonese** is made with **hk-cantonese-cc0 v0.0.6** (its contributors,
  https://huggingface.co/jmtl/hk-cantonese-cc0-qwen3-tts-GGUF, Apache-2.0), a Hong Kong voice for **Qwen3-TTS** (the Qwen
  team, Apache-2.0) trained on Mozilla Common Voice recordings (CC0). Changes: trimmed, loudness evened, compressed, and
  syllables that came out wrong moved to their own tone or taken from another clip.
