import { customPinyin, pinyin } from 'pinyin-pro';
import type { Language } from '../../types';

/** One romanisation that doesn't match the dictionary. */
export interface RomanisationProblem { id: string; text: string; expected: string; actual: string }

const normMandarin = (s: string) => s.replace(/v/g, 'ü').replace(/0$/, '5');

/** What pinyin-pro gets wrong in everyday sentences. */
customPinyin({
  只收: 'zhǐ shōu', 载我: 'zài wǒ', 呕吐: 'ǒu tù', 吐了: 'tù le', 刨冰: 'bào bīng', 咖喱: 'gā lí', 咖哩: 'kā lǐ', 蚵仔: 'é zǐ', 听不懂: 'tīng bu dǒng',
  意思: 'yì si', 地方: 'dì fang', 舒服: 'shū fu', 看看: 'kàn kan', 谢谢: 'xiè xie', 东西: 'dōng xi', 那里: 'nà li', 袋子: 'dài zi', 肚子: 'dù zi', 提子: 'tí zi',
});

/** Dictionary pinyin for each character (tone numbers, neutral tone 5, before tone changes): 我们 → wo3 men5. */
export function mandarinReading(text: string): string[] {
  return pinyin(text, { toneType: 'num', type: 'array', toneSandhi: false }).map(normMandarin);
}

function expected(lang: Language, text: string): string[] {
  if (lang === 'mandarin') return mandarinReading(text);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ToJyutping = require('to-jyutping');
  const tj = ToJyutping.default ?? ToJyutping;
  return (tj.getJyutpingList(text) as [string, string | null][]).map(([, j]) => j ?? '?');
}

/**
 * Everyday readings the dictionary lists differently. Single characters apply everywhere
 * (谁 is shuí in the dictionary but almost always said shéi; 嗎 maa3; 呢 ni1 as "this");
 * the rest apply only inside the word given, so they can't hide a mistake elsewhere
 * (位 is wai2 in 幾位 but wai6 in 位置).
 */
const VARIANTS: Record<Language, Record<string, string>> = {
  mandarin: { 谁: 'shei2', 有空: 'you3 kong4' },
  cantonese: {
    嗎: 'maa3', 呢: 'ni1', 坐: 'co5', // 坐 co5: "to sit, to ride" in everyday speech (zo6 is formal)
    // Hong Kong colloquial readings.
    訂房: 'deng6 fong2', 訂咗房: 'deng6 zo2 fong2', 訂咗: 'deng6 zo2', 間房: 'gaan1 fong2', 退房: 'teoi3 fong2',
    幾位: 'gei2 wai2', 一位: 'jat1 wai2', 兩位: 'loeng5 wai2', 三位: 'saam1 wai2', 四位: 'sei3 wai2', 五位: 'ng5 wai2',
    轉左: 'zyun3 zo2', 轉右: 'zyun3 jau6', 好近: 'hou2 kan5',
    唔好客氣: 'm4 hou2 haak3 hei3', // 唔好 "don't"; the guesser reads 好客 "hospitable" (hou3) inside it
  },
};

/** For each syllable of `text`, the variant readings allowed there (from every variant word it contains). */
function variantsAt(lang: Language, text: string): Set<string>[] {
  const chars = [...text];
  const allowed = chars.map(() => new Set<string>());
  for (const [word, reading] of Object.entries(VARIANTS[lang])) {
    const w = [...word];
    const r = reading.split(' ');
    for (let i = 0; i + w.length <= chars.length; i++) {
      if (w.every((c, k) => chars[i + k] === c)) r.forEach((x, k) => allowed[i + k].add(x));
    }
  }
  return allowed;
}

/**
 * Compare an item's romanisation with the dictionary reading (dictionary tones,
 * before Mandarin tone sandhi). Used by tests so wrong content can't ship.
 */
export function checkRomanisation(lang: Language, raw: { id: string; text: string; roman: string }): RomanisationProblem[] {
  const want = expected(lang, raw.text);
  const got = raw.roman.trim().split(/\s+/).map((p) => (lang === 'mandarin' ? normMandarin(p) : p));
  // Mandarin: a light neutral tone (5) after the first syllable is standard even where the
  // dictionary lists a full tone (谢谢 xièxie). Any other difference is an error.
  const allowed = variantsAt(lang, raw.text);
  const same = want.length === got.length && want.every((w, i) =>
    w === got[i]
    || allowed[i].has(got[i])
    || (lang === 'mandarin' && i > 0 && got[i] === w.replace(/[1-5]$/, '5')));
  return same ? [] : [{ id: raw.id, text: raw.text, expected: want.join(' '), actual: got.join(' ') }];
}
