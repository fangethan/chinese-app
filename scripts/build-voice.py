"""Makes the web version's voice (assets/voice): run again when lessons or travel phrases change.

  node --experimental-strip-types scripts/voice-texts.mjs > texts.json
  python3 -I scripts/build-voice.py texts.json WORK speak    # slow; what's already made is kept
  python3 -I scripts/build-voice.py texts.json WORK pack mandarin en
  python3 -I scripts/build-voice.py texts.json WORK pack cantonese    # its clips come from scripts/speak-cantonese.py

A person's recording is used wherever there is one. The rest is made by Kokoro. Each clip is listened to by SenseVoice, also
as the app will play it, and the pitch of its last syllable is measured: one that's misheard or ends on the wrong tone is
made again another way, and the best is kept (heard-*.json in WORK lists the leftovers).

WORK holds the free sources: kokoro-multi-lang-v1_1 (sherpa-onnx's tts-models release), sense-voice (model.onnx and
tokens.txt, from its asr-models release) and audio-cmn (github.com/hugolpz/audio-cmn).
Needs: pip install sherpa-onnx numpy soundfile lameenc pypinyin pyworld
"""
import hashlib
import io
import json
import os
import re
import sys
from collections import Counter

import numpy as np

RATE = 24000
KBPS = 24  # Cantonese loses its soft consonants at that, so it gets 32
MANDARIN, ENGLISH = 45, 0  # Kokoro's voices
# At the end of a phrase this voice drops so low that the tone is lost (三 comes out low, not high and level). So it says
# one of these after the phrase, which is cut off again at the silence before the k or t.
EXTRA = ['可以', '太大', '开门']
# Tone → does the last syllable sound like it? Its pitch at the start, middle and end, in semitones above 100 Hz.
RIGHT = {
    '1': lambda *p: min(p) > 14 and max(p) - min(p) < 4.5,
    '2': lambda a, b, c: c - min(a, b) > 1.5,
    '3': lambda a, b, c: min(b, c) < 13,
    '4': lambda a, b, c: max(a, b) > 13.5 and max(a, b) - c > 3,
    '5': lambda *p: min(p) < 16,
}
ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'neutral']
# The parts of a spoken correction (src/feedback/correction.ts, src/tones/describe.ts).
TONES = ['high and flat', 'rising', 'low and dipping', 'falling sharply', 'short and light', 'rising from mid to high',
         'mid and flat', 'low and falling', 'rising from low to mid', 'low and flat']
PAUSE = np.zeros(RATE // 3), ['。']  # between sentences, and at a comma
CORRECTION = ['Not quite.', 'Listen to', 'again.',
              *[f'should be {o} tone, {d}.' for o in ORDINALS for d in TONES],
              *[f'You said it with a {o} tone. Listen.' for o in ORDINALS]]
ENGLISH_TEXTS = CORRECTION + [*'ABCDEFGHIJKLMNOPQRSTUVWXYZ']  # letters for words like T恤

texts = json.load(open(sys.argv[1], encoding='utf8'))
work, step = sys.argv[2:4]
human = f'{work}/audio-cmn/64k'
words = {f[4:-4]: f'{human}/hsk/{f}' for f in os.listdir(f'{human}/hsk') if '_' not in f}
made = [t for t in texts['voice'] if t not in words]
jobs = [(t, MANDARIN) for t in made] + [(t, ENGLISH) for t in ENGLISH_TEXTS]


def clip_file(text, speaker):
    """Named after the text and how it's read, so a corrected reading makes a new clip."""
    said = texts['cantonese' if speaker == 'cantonese' else 'voice'].get(text, '')
    return f'{work}/clips/{speaker}-{hashlib.sha256((text + said).encode()).hexdigest()[:24]}.npy'


def readings(lexicon, name):
    """Writes a pronunciation list with every text read as the app shows it. The voice's own list has mistakes
    (肚子 as dǔ zi) and makes no tone changes between words (一杯 as yī bēi, for yì bēi)."""
    letters = {}  # pinyin → the voice's letters: what most characters with that sound have in its list
    with open(lexicon, encoding='utf8') as f:
        for char, *sounds in map(str.split, f):
            if char in texts['characters']:
                letters.setdefault(texts['characters'][char][:-1], Counter())[' '.join(sounds[:-1])] += 1
    letters = {**{syllable: n.most_common(1)[0][0] for syllable, n in letters.items()}, 'shei': 'ㄕ ㄟ', 'fo': 'ㄈ ㄛ'}
    with open(name, 'w', encoding='utf8') as f:
        for text in made:
            said = [f'{letters[s[:-1]]} {s[-1]}' for s in texts['voice'][text].replace('ü', 'v').split()]
            for run in re.findall(r'[\u3400-\u9fff]+', text):
                for at in range(0, len(run), 10):  # the longest it looks up at once
                    piece = run[at:at + 10]
                    f.write(f"{piece} {' '.join(said[:len(piece)])}\n")
                    del said[:len(piece)]
    return name


def mistakes(said, heard):
    """How many syllables differ, a wrong tone counting less than a wrong sound."""
    from pypinyin import Style, lazy_pinyin
    said, heard = (re.sub(r'[^\u4e00-\u9fff]', '', t) for t in (said, heard))
    if said == heard:
        return 0

    def differ(style):
        a, b = (lazy_pinyin(t, style=style) for t in (said, heard))
        row = list(range(len(b) + 1))
        for i, x in enumerate(a):
            new = [i + 1]
            for j, y in enumerate(b):
                new.append(min(row[j + 1] + 1, new[j] + 1, row[j] + (x != y)))
            row = new
        return row[-1]
    return differ(Style.NORMAL) + differ(Style.TONE3) / 4


def speak():
    import sherpa_onnx
    import soundfile
    part, parts = (int(n) for n in (sys.argv[4] if len(sys.argv) > 4 else '0/1').split('/'))
    d = f'{work}/kokoro-multi-lang-v1_1'
    own = readings(f'{d}/lexicon-zh.txt', f'{work}/readings-{part}.txt')
    kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=f'{d}/model.onnx', voices=f'{d}/voices.bin', tokens=f'{d}/tokens.txt',
        lexicon=f'{own},{d}/lexicon-us-en.txt,{d}/lexicon-zh.txt', data_dir=f'{d}/espeak-ng-data')
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=2)))
    ear = sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=f'{work}/sense-voice/model.onnx', tokens=f'{work}/sense-voice/tokens.txt', num_threads=2, language='zh')

    def say(text, speaker, speed):
        sound = tts.generate(text, sid=speaker, speed=speed)
        assert sound.sample_rate == RATE
        return tidy(np.array(sound.samples, np.float32))

    def hear(x):
        """What the ear makes of it: the characters, and when each one starts (seconds)."""
        quiet = np.zeros(RATE // 4)
        stream = ear.create_stream()
        stream.accept_waveform(RATE, np.concatenate([quiet, x, quiet]).astype(np.float32))
        ear.decode_stream(stream)
        return stream.result.tokens, [t - 0.25 for t in stream.result.timestamps]

    def quietest(x, start, end):
        """The quietest moment between two times, in hundredths of a second."""
        step = RATE // 100
        loud = [np.sqrt(np.mean(x[i:i + 3 * step] ** 2)) for i in range(0, len(x) - 3 * step, step)]
        return (start + int(np.argmin(loud[start:end])) + 1) * step

    def without(extra, x):
        """The sound up to the silence before `extra`; None if that can't be found."""
        said, times = hear(x)
        at = next((i for i in range(len(said) - 1, 0, -1) if said[i] == extra[0]), None)
        if at is None:
            return None
        start, end = round(times[at - 1] * 100) + 15, round(times[at] * 100) + 8  # past the last syllable's own f or s
        return x[:quietest(x, start, end)] if end > start else None

    def letter(name):
        """Said alone, B comes out as "bay". So it's cut from a sentence, at the silence before the ear notices it."""
        x = say(f'This is the letter, {name}.', ENGLISH, 0.9)
        at = round(hear(x)[1][-1] * 100)
        return tidy(x[quietest(x, at - 16, at):])

    os.makedirs(f'{work}/clips', exist_ok=True)
    misheard = {}
    for i, (text, speaker) in enumerate(jobs[part::parts]):
        if i % 100 == 0:
            print(f'part {part}: {i}/{len(jobs[part::parts])}, {len(misheard)} misheard', flush=True)
        if os.path.exists(clip_file(text, speaker)):
            continue
        if speaker == ENGLISH:
            np.save(clip_file(text, speaker), letter(text) if text in 'BCDEGPTVZ' else say(text, speaker, 0.9))
            continue
        best = None
        tone = texts['voice'][text][-1]
        ways = [('', 0.9), *((e, 0.85) for e in EXTRA), (EXTRA[0], 0.75), ('', 0.8)]
        for extra, speed in ways[1:] + ways[:1] if tone in '14' else ways:
            sound = say(re.sub(r'\W+$', '', text) + extra + '。', speaker, speed)
            if extra:
                sound = without(extra, sound)
                if sound is None:
                    continue
                sound = tidy(sound)
            said, times = hear(sound)
            packed = soundfile.read(io.BytesIO(mp3(sound, KBPS)), dtype='float32')[0]  # 我 can become 不 here
            score = mistakes(text, ''.join(said)) + mistakes(text, ''.join(hear(packed)[0])) + (not times or not RIGHT[tone](*pitch(sound[int(max(0, times[-1]) * RATE):]))) / 2
            if best is None or score < best[0]:
                best = (score, sound, ''.join(said))
            if score == 0:
                break
        np.save(clip_file(text, speaker), best[1])
        if best[0] >= 1:
            misheard[text] = best[2]
            with open(f'{work}/heard-{part}.json', 'w', encoding='utf8') as f:
                json.dump(misheard, f, ensure_ascii=False, indent=1)


def pitch(x):
    """How high it starts, goes on and ends, in semitones above 100 Hz."""
    import pyworld
    hz, _ = pyworld.dio(x.astype(np.float64), RATE, f0_floor=80, f0_ceil=500, frame_period=10)
    parts = np.array_split(12 * np.log2(hz[hz > 0] / 100), 3)
    return [float(np.median(p)) if len(p) else 0 for p in parts]


def recording(name):
    """One of audio-cmn's recordings, at RATE."""
    import soundfile
    x, rate = soundfile.read(name, dtype='float32', always_2d=True)
    x = x[:, 0]
    size = round(len(x) * RATE / rate)
    spectrum = np.fft.rfft(x)[:size // 2 + 1]
    return tidy(np.fft.irfft(spectrum, size) * size / len(x))


def tidy(x, soft=False):
    """Trims the silence before a clip and the breath after it (heard as an extra "a"), and evens the loudness.
    `soft` keeps the quiet starts and ends of the Cantonese voice, such as the m of 甜."""
    step = RATE // 50
    loud = np.sqrt([np.mean(x[i:i + step] ** 2) for i in range(0, len(x), step)])
    start = (np.flatnonzero(loud > (0.02 if soft else 0.05) * loud.max())[0] - (4 if soft else 3)) * step
    end = (np.flatnonzero(loud > (0.015 if soft else 0.12) * loud.max())[-1] + (8 if soft else 4)) * step
    x = x[max(0, start):end].copy()
    x[-4 * step:] *= np.linspace(1, 0, 4 * step)
    level = np.sqrt(np.mean(x[np.abs(x) > 0.1 * np.abs(x).max()] ** 2))
    return x * min(0.18 / level, 0.97 / np.abs(x).max())


def mp3(x, kbps):
    import lameenc
    e = lameenc.Encoder()
    e.set_bit_rate(kbps)
    e.set_in_sample_rate(RATE)
    e.set_out_sample_rate(RATE)
    e.set_channels(1)
    e.set_quality(2)
    e.silence()
    return bytes(e.encode((x * 32767).astype(np.int16).tobytes()) + e.flush())


def pack():
    os.makedirs('assets/voice', exist_ok=True)
    syllables = {f[4:-4]: f'{human}/syllabs/{f}' for f in os.listdir(f'{human}/syllabs')}

    def write(name, clips):
        """clips: (sound, every text it is for)."""
        index, out = {}, bytearray()
        for sound, says in clips:
            start = len(out)
            out += sound if isinstance(sound, bytes) else mp3(sound, 32 if name == 'cantonese' else KBPS)
            index.update({t: [start, len(out)] for t in says})
        with open(f'assets/voice/{name}.voice', 'wb') as f:
            f.write(out)
        with open(f'assets/voice/{name}.dict', 'w', encoding='utf8') as f:
            json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
        print(name, len(index), 'texts', round(len(out) / 1e6, 1), 'MB')

    def mandarin():
        yield PAUSE
        for text in made:
            yield np.load(clip_file(text, MANDARIN)), [text]
        for word in sorted(words):
            if len(word) > 1:
                yield recording(words[word]), [word]
        same = {}  # characters said the same share one clip
        for c, syllable in texts['characters'].items():
            same.setdefault(syllable, []).append(c)
        for syllable, chars in same.items():
            source = syllables.get(syllable) or next((words[c] for c in chars if c in words), None)
            if source:
                yield recording(source), chars
            elif syllable.endswith('0') and f'{syllable[:-1]}3' in syllables:
                # Few light tones were recorded (吗, 的, 呢). The start of the third tone is as short and low.
                sound = recording(syllables[f'{syllable[:-1]}3'])
                yield tidy(sound[:len(sound) // 2]) * 0.7, chars

    def cantonese():
        with open('assets/voice/cantonese.dict', encoding='utf8') as f:
            index = json.load(f)
        with open('assets/voice/cantonese.voice', 'rb') as f:
            before = f.read()

        def clip(text, file):
            """The clip in WORK, or else the one the app already has."""
            return tidy(np.load(file), soft=True) if os.path.exists(file) else before[slice(*index[text])]

        yield PAUSE
        for text in texts['cantonese']:
            yield clip(text, clip_file(text, 'cantonese')), [text]
        same = {}
        for c, syllable in texts['cantoneseCharacters'].items():
            same.setdefault(syllable, []).append(c)
        for syllable, chars in same.items():
            file = f'{work}/clips/cantonese-{syllable}.npy'
            if syllable in index or os.path.exists(file):
                yield clip(syllable, file), chars

    def en():
        yield PAUSE
        for text in ENGLISH_TEXTS:
            yield np.load(clip_file(text, ENGLISH)), [text]

    for make in (mandarin, cantonese, en):
        if make.__name__ in sys.argv[4:]:
            write(make.__name__, make())


{'speak': speak, 'pack': pack}[step]()
