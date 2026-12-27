// Prints everything the web version's voice needs, as JSON, for scripts/build-voice.py and scripts/speak-cantonese.py:
// `voice`: Mandarin lesson texts, travel phrases and orders, each spoken whole → its syllables as they're said;
// `characters`: every other character → its syllable, and each syllable in the dictionary's readings → itself.
// `cantonese` and `cantoneseCharacters` are the same for Cantonese, clearest characters first.
import fs from 'node:fs';
import { customPinyin, pinyin } from 'pinyin-pro';
import ToJyutpingModule from 'to-jyutping';
import { CANTONESE_READINGS } from '../src/lookup/cantoneseWords.ts';
import { TRAVEL_PHRASES } from '../src/lookup/travelPhrases.ts';
import { applyMandarinSandhi } from '../src/tones/sandhi.ts';

const HAN = /\p{Script=Han}/u;
const COURSE = 'src/content/course';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const cedict = readJson('assets/dict/cedict.dict');
const ToJyutping = ToJyutpingModule.default ?? ToJyutpingModule;

/** Traditional → simplified by the longest dictionary word, as toSimplified() in src/lookup/dictionary.ts does. */
const simplifiedOf = new Map();
for (const [simplified, traditional] of cedict) if (!simplifiedOf.has(traditional)) simplifiedOf.set(traditional, simplified);
const toSimplified = (text) => {
  let out = '';
  for (let at = 0, size; at < text.length; at += size) {
    size = Math.min(8, text.length - at);
    while (size > 1 && !simplifiedOf.has(text.slice(at, at + size))) size--;
    const word = text.slice(at, at + size);
    out += simplifiedOf.get(word) ?? word;
  }
  return out;
};

const voice = new Map();
/** The app's own tone changes (一, 不, 3-3), so copying the voice is what its marking expects. Punctuation is a pause. */
function said(text, roman) {
  const syllables = roman.match(/[a-zü]+\d/g);
  return text.match(/\p{Script=Han}+/gu).flatMap((run) => applyMandarinSandhi([...run].map((char) => {
    const syllable = syllables.shift();
    return { char, base: syllable.slice(0, -1), tone: Number(syllable.at(-1)) || 5 };
  }))).map((s) => s.base + s.tone).join(' ');
}
/** Every `text` in the lessons, read as its `roman`; "我是{country}人" becomes one text for each country. */
function collect(x, slots, add) {
  if (Array.isArray(x)) for (const y of x) collect(y, slots, add);
  else if (x && typeof x === 'object') {
    if (typeof x.text === 'string') {
      let ways = [x];
      for (const slot of new Set([...x.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))) {
        ways = ways.flatMap((way) => slots[slot].map((w) => ({
          text: way.text.replaceAll(`{${slot}}`, w.text),
          roman: way.roman.replaceAll(`{${slot}}`, w.roman),
          spoken: way.spoken?.replaceAll(`{${slot}}`, w.spoken ?? w.roman),
        })));
      }
      for (const way of ways) add(way);
    }
    for (const y of Object.values(x)) collect(y, slots, add);
  }
}
function lessons(lang, add) {
  for (const f of fs.readdirSync(COURSE).filter((n) => n.startsWith(lang))) {
    const stage = readJson(`${COURSE}/${f}`);
    collect(stage, stage.slots, add);
  }
  collect(readJson(`src/content/practice-${lang}.json`), {}, add);
}
lessons('mandarin', (way) => voice.set(way.text, way.spoken ?? said(way.text, way.roman)));
// Travel phrases and orders have no reading of their own. What pinyin-pro gets wrong in them:
customPinyin({
  只收: 'zhǐ shōu', 载我: 'zài wǒ', 呕吐: 'ǒu tù', 刨冰: 'bào bīng', 咖喱: 'gā lí', 咖哩: 'kā lǐ', 蚵仔: 'é zǐ', 听不懂: 'tīng bu dǒng',
  意思: 'yì si', 地方: 'dì fang', 舒服: 'shū fu', 看看: 'kàn kan', 袋子: 'dài zi', 肚子: 'dù zi', 提子: 'tí zi',
});
const add = (taiwan) => {
  const text = toSimplified(taiwan);
  voice.set(text, said(text, pinyin(text, { toneType: 'num', nonZh: 'removed' })));
};
for (const [, taiwan] of TRAVEL_PHRASES) add(taiwan);
// Orders are put together from the pieces written in orders.ts, so those are what's spoken.
const pieces = [...fs.readFileSync('src/lookup/orders.ts', 'utf8').matchAll(/'([^'\n]+)'/g)].map((m) => m[1]).filter((p) => HAN.test(p) && !p.includes('$'));
pieces.forEach(add);
for (const n of '一两三四五六七八九十') for (const unit of ['杯', '瓶', '碗', '份', '个', '颗', '罐']) add(n + unit);
add('我要');

const characters = {};
for (const c of new Set([...voice.keys(), ...cedict.flatMap(([s, t]) => [s, t])].join(''))) {
  if (HAN.test(c)) characters[c] = pinyin(c, { toneType: 'num', v: true });
}
// For a character read another way than usual (量 in 水量), found by the reading on the card.
for (const [, , roman] of cedict) for (const s of roman.toLowerCase().split(' ')) characters[s] = s.replace('ü', 'v').replace('5', '0');

const cantonese = new Map();
lessons('cantonese', (way) => cantonese.set(way.text, way.spoken ?? way.roman));
// Everything else is read as Look it up shows it: by to-jyutping, taught these (see src/lookup/cantonese.ts).
const taught = { ...CANTONESE_READINGS };
for (const f of fs.readdirSync(COURSE).filter((n) => n.startsWith('cantonese'))) {
  for (const u of readJson(`${COURSE}/${f}`).units) for (const x of [...u.items, ...u.phrases ?? []]) taught[x.text] = x.roman;
}
const reader = ToJyutping.customize(Object.fromEntries(Object.entries(taught).filter(([text]) => [...text].length > 1)));
const jyutping = (text) => taught[text] ?? reader.getJyutpingList(text).filter(([c, j]) => j && HAN.test(c)).map(([, j]) => j).join(' ');
const addCantonese = (text) => { if (!cantonese.has(text)) cantonese.set(text, jyutping(text)); };
for (const [, , text] of TRAVEL_PHRASES) addCantonese(text);
pieces.forEach(addCantonese);
for (const n of '一兩三四五六七八九十') for (const unit of ['杯', '支', '碗', '碟', '份', '個', '隻', '籠', '罐']) addCantonese(n + unit);
addCantonese('我要');

const cantoneseCharacters = {};
const cccanto = readJson('assets/dict/cccanto.dict');
const uses = new Map();
for (const word of [...cantonese.keys(), ...cccanto.flatMap(([t, s]) => [t, s]), ...cedict.flatMap(([s, t]) => [s, t])]) {
  for (const c of word) if (HAN.test(c)) uses.set(c, (uses.get(c) ?? 0) + 1);
}
const clear = ([c, n]) => n / (ToJyutping.getJyutpingCandidates(c)[0][1]?.length ?? 1); // used often, and read only one way
for (const [c] of [...uses].sort((a, b) => clear(b) - clear(a))) {
  const syllable = cantonese.get(c) ?? jyutping(c);
  if (/^[a-z]+[1-6]$/.test(syllable)) cantoneseCharacters[c] = syllable; // not 卅, two syllables
}
const readings = [...cantonese.values(), ...cccanto.map((w) => w[3]), ...Object.values(readJson('assets/dict/canto-readings.json')), ...cedict.map(([, t]) => jyutping(t))];
for (const s of readings.join(' ').toLowerCase().match(/[a-z]+[1-6]/g)) cantoneseCharacters[s] = s;

// A character by itself is a syllable: a person says those (the made voice's tones aren't clear enough alone).
const phrases = (texts) => Object.fromEntries([...texts].filter(([, syllables]) => syllables.includes(' ')));
console.log(JSON.stringify({ voice: phrases(voice), characters, cantonese: phrases(cantonese), cantoneseCharacters }));
