// Prints everything the web version's Mandarin voice needs, as JSON, for scripts/build-voice.py:
// `voice`: lesson texts, travel phrases and orders, each spoken whole → its syllables as they're said;
// `characters`: every other character → its syllable, and each syllable in the dictionary's readings → itself.
import fs from 'node:fs';
import { customPinyin, pinyin } from 'pinyin-pro';
import { TRAVEL_PHRASES } from '../src/lookup/travelPhrases.ts';
import { applyMandarinSandhi } from '../src/tones/sandhi.ts';

const HAN = /\p{Script=Han}/u;
const COURSE = 'src/content/course';
const cedict = JSON.parse(fs.readFileSync('assets/dict/cedict.dict', 'utf8'));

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
function collect(x, slots) {
  if (Array.isArray(x)) for (const y of x) collect(y, slots);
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
      for (const way of ways) voice.set(way.text, way.spoken ?? said(way.text, way.roman));
    }
    for (const y of Object.values(x)) collect(y, slots);
  }
}
for (const f of fs.readdirSync(COURSE).filter((n) => n.startsWith('mandarin'))) {
  const stage = JSON.parse(fs.readFileSync(`${COURSE}/${f}`, 'utf8'));
  collect(stage, stage.slots);
}
collect(JSON.parse(fs.readFileSync('src/content/practice-mandarin.json', 'utf8')), {});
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
for (const [, piece] of fs.readFileSync('src/lookup/orders.ts', 'utf8').matchAll(/'([^'\n]+)'/g)) if (HAN.test(piece) && !piece.includes('$')) add(piece);
for (const n of '一两三四五六七八九十') for (const unit of ['杯', '瓶', '碗', '份', '个', '颗', '罐']) add(n + unit);
add('我要');

const characters = {};
for (const c of new Set([...voice.keys(), ...cedict.flatMap(([s, t]) => [s, t])].join(''))) {
  if (HAN.test(c)) characters[c] = pinyin(c, { toneType: 'num', v: true });
}
// For a character read another way than usual (量 in 水量), found by the reading on the card.
for (const [, , roman] of cedict) for (const s of roman.toLowerCase().split(' ')) characters[s] = s.replace('ü', 'v').replace('5', '0');
// A character by itself is a syllable: a person says those (the made voice's tones aren't clear enough alone).
console.log(JSON.stringify({ voice: Object.fromEntries([...voice].filter(([, syllables]) => syllables.includes(' '))), characters }));
