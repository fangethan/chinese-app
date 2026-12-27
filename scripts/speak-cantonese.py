"""Makes the Cantonese clips of the web version's voice. Run again when Cantonese lessons or travel phrases change.

  node --experimental-strip-types scripts/voice-texts.mjs > texts.json
  python3 -I scripts/speak-cantonese.py texts.json WORK    # chooses the clips; writes what's left to record to WORK/takes.tsv
  qwen3-tts-cli -m MODEL --codec-model CODEC --speaker hk_voice_343 -l chinese --serve < WORK/takes.tsv    # slow
  (run both again until only the 60 or so sounds this voice never says right are left, then)
  python3 -I scripts/build-voice.py texts.json WORK pack cantonese

Only what's missing from assets/voice/cantonese.dict is made: all of it took 10 hours. If a text's reading changes, take the
text out of that file first.

The voice is jmtl/hk-cantonese-cc0-qwen3-tts-GGUF. It sometimes says a wrong sound or tone, so every take is checked:
SenseVoice must hear the right sounds, and each syllable's pitch must clearly fit its tone and not the other five, compared
with how this voice usually says that tone in that place (scripts/cantonese-tones.json, learned from 3,000 of its clips).
A sentence with a doubtful tone or two gets just those syllables' pitch corrected.

About 120 sentences never came right, however often they were recorded. Those were finished by hand: a syllable or two swapped
for the same syllable from a sentence where this voice says it right, then checked like the others.

Short sounds aren't clear when the voice says them alone. So each sound is cut from "呢個字讀X" and given the pitch of
each of its tones.

WORK holds sense-voice (model.onnx and tokens.txt, from sherpa-onnx's asr-models release).
Needs: pip install sherpa-onnx numpy soundfile pyworld ToJyutping
"""
import hashlib
import json
import os
import re
import sys
from collections import Counter
from functools import lru_cache

import numpy as np
import pyworld
import sherpa_onnx
import soundfile
import ToJyutping

HAN = re.compile(r'[\u3400-\u9fff]')
TONES = json.load(open('scripts/cantonese-tones.json', encoding='utf8'))
LINES, SPREAD, SLIPS = (np.array(TONES[k]) for k in ('lines', 'spread', 'slips'))
CLEAR = np.linalg.inv(SPREAD)
ONE = np.ones(10)
HEIGHT = 1.6  # how much the height of whole clips varies, in semitones
# The tones of a syllable by itself, in semitones above 100 Hz: high, rising, middle, falling, low rising, low.
ALONE = {
    '1': [19.3, 19.6, 19.6, 19.4, 19.0], '2': [13.6, 12.6, 13.6, 16.6, 19.0], '3': [16.0, 15.8, 15.6, 15.4, 15.1],
    '4': [13.0, 11.8, 10.6, 9.6, 9.0], '5': [13.2, 12.4, 12.8, 14.2, 15.6], '6': [13.6, 13.3, 13.1, 12.9, 12.6],
}

texts = json.load(open(sys.argv[1], encoding='utf8'))
work = sys.argv[2]
ear = sherpa_onnx.OfflineRecognizer.from_sense_voice(
    model=f'{work}/sense-voice/model.onnx', tokens=f'{work}/sense-voice/tokens.txt', num_threads=2, language='yue')
traditional = {}
for simple, full, *_ in json.load(open('assets/dict/cedict.dict', encoding='utf8')):
    if len(simple) == 1:
        traditional.setdefault(simple, set()).add(full)


@lru_cache(None)
def sounds(char):
    """Every sound (without its tone) the character can have."""
    return {j[:-1] for c in {char, *traditional.get(char, [])} for j in ToJyutping.get_jyutping_candidates(c)[0][1] or []}


def near(sound):
    """The sounds the ear, like many people in Hong Kong, doesn't tell apart: n/l, ng-/none, gwo/go and the last consonant."""
    swaps = [('^n(?!g)', 'l'), ('^l', 'n'), ('^ng(?=[aeiou])', ''), ('^(?=[aeiou])', 'ng'), ('^gwo', 'go'), ('^go', 'gwo'),
             ('ng$', 'n'), ('n$', 'ng'), ('k$', 't'), ('t$', 'k'), ('p$', 't'), ('t$', 'p'), ('p$', 'k'), ('k$', 'p')]
    return {sound, *(re.sub(a, b, sound) for a, b in swaps)}


def hear(x, rate):
    """The characters the ear makes of it, and when each one starts (seconds)."""
    quiet = np.zeros(rate // 4)
    stream = ear.create_stream()
    stream.accept_waveform(rate, np.concatenate([quiet, x, quiet]).astype(np.float32))
    ear.decode_stream(stream)
    said = [(c, max(0, t - .21)) for c, t in zip(stream.result.tokens, stream.result.timestamps) if HAN.match(c)]
    return [c for c, _ in said], [t for _, t in said]


def misheard(syllables, said):
    """How many sounds were heard wrong, one that's only near counting for a quarter."""
    if len(said) != len(syllables):
        return 99
    return sum(0 if s[:-1] in sounds(c) else .25 if near(s[:-1]) & sounds(c) else 1 for s, c in zip(syllables, said))


def loudness(x, rate, frames):
    step = rate // 200
    e = [np.mean(x[max(0, (i - 2) * step):(i + 3) * step] ** 2) if i * step < len(x) else 0 for i in range(frames)]
    return 10 * np.log10(np.maximum(e, 1e-12) / max(e))


def borders(db, starts):
    """The 5 ms steps between the syllables: the quietest moment just before the ear notices the next one."""
    out = [max(0, int(starts[0] * 200) - 6)]
    for start in starts[1:]:
        a, b = max(out[-1] + 8, int(start * 200) - 14), int(start * 200) + 4
        out.append(a + int(np.argmin(db[a:b])) if b > a else a)
    return [*out, len(db)]


def voiced(db, on, starts):
    """Per syllable, the 5 ms steps where it really sounds: not the breath after it."""
    cuts = borders(db, starts)
    return [a + np.flatnonzero(on[a:b] & (db[a:b] >= db[a:b].max(initial=-99) - 16) & (db[a:b] >= -30))
            for a, b in zip(cuts, cuts[1:])]


def pitch_lines(x, rate, starts):
    """Each syllable's pitch at ten points, in semitones above 100 Hz; None where there is too little voice."""
    hz, at = pyworld.dio(x, rate, f0_floor=75, f0_ceil=500, frame_period=5)
    hz = pyworld.stonemask(x, hz, at, rate)
    high = 12 * np.log2(np.maximum(hz, 1) / 100)
    out = []
    for v in voiced(loudness(x, rate, len(hz)), hz > 0, starts):
        slips = [i for i in range(1, len(v) - 1) if min(abs(high[v[i]] - high[v[i - 1]]), abs(high[v[i]] - high[v[i + 1]])) > 4]
        v = np.maximum(np.delete(high[v], slips), 8) if len(v) else v
        out.append(np.interp(np.linspace(0, len(v) - 1, 10), np.arange(len(v)), v) if len(v) >= 9 else None)
    return out


def usual(tones, i, asks, tone=None):
    """How this voice usually says `tone` as syllable i: lower towards the end, and pulled by the tones beside it."""
    n, t = len(tones), (tone or tones[i]) - 1
    x = np.zeros(50)
    x[t] = 1
    if n == 1:
        x[6 + t] = 1
    elif i == n - 1:
        x[(18 if asks else 12) + t] = 1
    else:
        x[24 + t] = i / (n - 1) - .3
    x[30 + (tones[i - 1] if i else 0)] = x[37 + (tones[i + 1] if i < n - 1 else 0)] = 1
    x[44:] = i / 10, min(n, 14) / 10, i == 0, i == n - 2, i / max(1, n - 1), n == 2
    return x @ LINES


def height(tones, lines, asks, skip):
    """How much higher this clip is than usual, from every syllable not in `skip`, and how unsure that is."""
    k = ONE @ CLEAR @ ONE
    use = [i for i, line in enumerate(lines) if line is not None and i not in skip]
    unsure = 1 / (len(use) * k + 1 / HEIGHT ** 2)
    return unsure * sum(ONE @ CLEAR @ (lines[i] - usual(tones, i, asks)) for i in use), unsure


def wrong_tones(tones, lines, asks, sure=.9):
    """The syllables that aren't surely on their own tone. Correcting one that was right does little harm; leaving a wrong
    one would teach it."""
    out = []
    for i, line in enumerate(lines):
        if line is None:
            continue
        up, unsure = height(tones, lines, asks, [i])
        clear = np.linalg.inv(SPREAD + unsure)
        off = np.array([e @ clear @ e / 2 for e in (line - up - usual(tones, i, asks, t) for t in range(1, 7))])
        likely = np.exp(off.min() - off) * SLIPS[tones[i] - 1]
        if likely[tones[i] - 1] < likely.sum() * sure:
            out.append(i)
    return out


def with_pitch(x, rate, moved):
    """x with a new pitch: `moved` gets each 5 ms step's pitch (semitones, nan without voice) and changes it."""
    x = np.ascontiguousarray(x, np.float64)
    hz, at = pyworld.harvest(x, rate, f0_floor=70, f0_ceil=520, frame_period=5)
    high = moved(np.where(hz > 0, 12 * np.log2(np.maximum(hz, 1) / 100), np.nan))
    new = np.where(np.isnan(high), 0, 100 * 2 ** (np.nan_to_num(high) / 12))
    y = pyworld.synthesize(new, pyworld.cheaptrick(x, hz, at, rate), pyworld.d4c(x, hz, at, rate), rate, 5)
    return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]


def corrected(x, rate, tones, starts, lines, asks, wrong):
    """The clip with only the `wrong` syllables moved onto their tone's usual pitch. The rest stays as recorded."""
    up, _ = height(tones, lines, asks, wrong)
    changed = []

    def move(high):
        on, db = ~np.isnan(high), loudness(x, rate, len(high))
        steps, cuts = voiced(db, on, starts), borders(db, starts)
        inside = np.zeros(len(high), bool)
        for i in wrong:
            if len(steps[i]) < 9:
                continue
            line = usual(tones, i, asks) + up
            if tones[i] in (3, 4, 6):  # these don't turn up at the end
                line[5:] = np.minimum.accumulate(line[4:])[1:]
            v = cuts[i] + np.flatnonzero(on[cuts[i]:cuts[i + 1]])
            high[v] = np.interp(v, np.linspace(steps[i][0], steps[i][-1], 10), line)
            inside[cuts[i]:cuts[i + 1]] = True
        smooth = high.copy()
        for k in np.flatnonzero(np.diff(inside.astype(int))):  # a slope, not a jump, where it meets its neighbour
            for q in range(max(3, k - 4), min(len(high) - 3, k + 6)):
                if on[q]:
                    smooth[q] = np.nanmean(high[q - 3:q + 4])
        changed.append(inside)
        return smooth
    y = with_pitch(x, rate, move)
    fade = rate // 100
    mix = np.interp(np.arange(len(x)) * 200 / rate, np.arange(len(changed[0])), changed[0].astype(float))
    mix = np.convolve(np.pad(mix, fade, mode='edge'), np.ones(2 * fade + 1) / (2 * fade + 1), 'valid')[:len(x)]
    return x * (1 - mix) + y * mix


def last_syllable(x, rate, starts):
    """X alone, cut from "…讀X" where 讀 closes on its silent k."""
    step = rate // 200
    loud = np.array([np.mean(x[i:i + 3 * step] ** 2) for i in range(0, len(x) - 3 * step, step)])
    a, b = int((starts[-2] + .1) * 200), int((starts[-1] + .03) * 200)
    a = max(0, min(a, b - 4))
    y = x[(a + int(np.argmin(loud[a:b])) + 1) * step:]
    on = np.flatnonzero([np.mean(y[i:i + step] ** 2) > .0036 * loud.max() for i in range(0, len(y) - step, step)])
    y = y[max(0, on[0] - 2) * step:(on[-1] + 6) * step].copy()
    y[-6 * step:] *= np.linspace(1, 0, len(y[-6 * step:]))
    return y


def ended(x, rate, last):
    """The clip up to the first silence after its last syllable starts. This voice can ramble on after it."""
    db, at = loudness(x, rate, len(x) * 200 // rate), int(last * 200) + 30
    quiet = np.flatnonzero(np.convolve(db[at:] < -30, np.ones(16), 'valid') == 16) if len(db) > at + 16 else []
    return x[:(at + quiet[0] + 8) * rate // 200] if len(quiet) else x


def take(name, k):
    return f'{work}/cantonese/{name}-{k}.wav'


def named(text, reading):
    return hashlib.sha256((text + reading).encode()).hexdigest()[:24]


def takes(name):
    """The recordings made so far."""
    k = 1
    while os.path.exists(take(name, k)):
        yield soundfile.read(take(name, k))
        k += 1


def sentence(text, reading):
    """The best clip of a sentence: a take that's right as it is, else one with its tones corrected; None if there is neither."""
    syllables = reading.split()
    tones, asks = [int(s[-1]) for s in syllables], text[-1] in '？?'
    heard = []
    for x, rate in takes(named(text, reading)):
        said, starts = hear(x, rate)
        said, starts = said[:len(syllables)], starts[:len(syllables)]
        x = ended(x, rate, starts[-1]) if starts else x
        off = misheard(syllables, said)
        long = np.ptp(np.flatnonzero(loudness(x, rate, len(x) * 200 // rate) > -30)) / 200
        if off < 1 and long < 1.6 * (.28 * len(tones) + .55):  # else there's more in it than the text
            lines = pitch_lines(x, rate, starts)
            heard.append((wrong_tones(tones, lines, asks), off, x, rate, starts, lines))
    for wrong, _, x, rate, starts, lines in sorted(heard, key=lambda h: (len(h[0]), h[1])):
        if wrong:
            x = corrected(x, rate, tones, starts, lines, asks, wrong)
        if not wrong or misheard(syllables, hear(x, rate)[0]) < 1 and not wrong_tones(tones, pitch_lines(x, rate, starts), asks, .5):
            return x
    return None


def sound(name):
    """A syllable without its tone, or None if no take has the right sound."""
    for x, rate in takes(name):
        said, starts = hear(x, rate)
        if len(said) < 2:
            continue
        alone = last_syllable(x, rate, starts)
        if near(name) & (sounds(said[-1]) | {s for c in hear(alone, rate)[0][:1] for s in sounds(c)}):
            return alone, rate
    return None


def main():
    os.makedirs(f'{work}/cantonese', exist_ok=True)
    os.makedirs(f'{work}/clips', exist_ok=True)
    phrases, characters = texts['cantonese'], texts['cantoneseCharacters']
    with open('assets/voice/cantonese.dict', encoding='utf8') as f:
        there = json.load(f)
    left, said_with = [], {}
    for text, reading in phrases.items():
        clip = f'{work}/clips/cantonese-{named(text, reading)}.npy'
        if text not in there and not os.path.exists(clip):
            x = sentence(text, reading)
            if x is None:
                left.append((named(text, reading), text if text[-1] in '。？！' else f'{text}。'))
            else:
                np.save(clip, x.astype(np.float32))
    for char, syllable in characters.items():
        said_with.setdefault(syllable[:-1], {}).setdefault(syllable[-1], []).append(char)
    for name, by_tone in said_with.items():
        if all(name + tone in there or os.path.exists(f'{work}/clips/cantonese-{name}{tone}.npy') for tone in by_tone):
            continue
        found = sound(name)
        chars = [c for cs in by_tone.values() for c in cs if HAN.match(c)]
        if found is None and chars:
            left.append((name, f'呢個字讀{chars[len(list(takes(name))) % len(chars)]}。'))
        for tone in by_tone if found else []:
            x, rate = found
            line = np.array(ALONE[tone])

            def move(high):
                on = np.flatnonzero(~np.isnan(high))
                high[on] = np.interp(on, np.linspace(on[0], on[-1], len(line)), line)
                return high
            np.save(f'{work}/clips/cantonese-{name}{tone}.npy', with_pitch(x, rate, move).astype(np.float32))
    with open(f'{work}/takes.tsv', 'w', encoding='utf8') as f:
        for name, text in left:
            k = len(list(takes(name))) + 1
            f.write(f'{take(name, k)}\t{k}\t{text}\n')
    print(len(left), 'left to record:', Counter(len(text) > 6 for _, text in left))


main()
