# Voice clips

The web version's Mandarin voice, made by `scripts/build-voice.py`. `*.voice` is one mp3 of every clip in a row;
`*.dict` (JSON) says which bytes are which text.

- **Lesson words and sentences, travel phrases, orders and the English corrections** are made with
  **Kokoro-82M v1.1-zh** (hexgrad, https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh, Apache-2.0).
- **Single characters and other dictionary words** are recordings from **Audio-CMN**
  (https://github.com/hugolpz/audio-cmn/), 2015, Chen Wang, Yue Tan, Nicolas Vion, Hugo Pierre Lopez, licensed under
  **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/). Changes: silence trimmed, loudness evened,
  compressed, and some light tones (子 in 帽子) made from the first half of the third tone. `mandarin.voice` is shared
  under the same licence, not the app's MIT licence.
