import { exactEnglish } from './dictionary';
import { didYouMean } from './englishBreakdown';

/**
 * Food and drink orders as whole sentences: "no coriander beef noodle soup, two please" → 我要兩碗牛肉麵，不要香菜。
 * What's typed is sorted into how many, what, and how they'd like it, then written in Chinese order, so the English
 * word order never shows through. One word it doesn't know and there is no order: a guess could be the wrong dish.
 */
export interface Order { english: string; taiwan: string; cantonese: string }

/** Both languages; one string when they're written the same. */
type Both = string | [taiwan: string, cantonese: string];
const taiwan = (b: Both) => (typeof b === 'string' ? b : b[0]);
const cantonese = (b: Both) => (typeof b === 'string' ? b : b[1]);

const NUMBERS: [string, string][] = [
  ['one|1|another', '一'], ['two|2', '兩'], ['three|3', '三'], ['four|4', '四'], ['five|5', '五'],
  ['six|6', '六'], ['seven|7', '七'], ['eight|8', '八'], ['nine|9', '九'], ['ten|10', '十'],
];

const CUP = '杯';
const BOTTLE: Both = ['瓶', '支'];
const BOWL = '碗';
const PLATE: Both = ['份', '碟'];
const SERVING = '份';
const PIECE = '個';
const EGG: Both = ['顆', '隻'];
const COUNTED_BY: [string, Both][] = [
  ['cup of|glass of', CUP], ['bowl of', BOWL], ['plate of', PLATE], ['serving of|portion of|order of', SERVING],
  ['bottle of', BOTTLE], ['can of', '罐'],
];

/** Flavours go before a drink, in the same order as in English: peach oolong + milk tea → 蜜桃烏龍奶茶. */
const FLAVOURS: [string, Both][] = [
  ['peach', '蜜桃'], ['mango', '芒果'], ['lychee|litchi', '荔枝'], ['strawberry', ['草莓', '士多啤梨']],
  ['passionfruit|passion fruit', '百香果'], ['lemon', '檸檬'], ['grapefruit', ['葡萄柚', '西柚']], ['grape', ['葡萄', '提子']],
  ['orange', ['柳橙', '橙']], ['apple', '蘋果'], ['watermelon', '西瓜'], ['pineapple', ['鳳梨', '菠蘿']], ['papaya', '木瓜'],
  ['banana', '香蕉'], ['honey', '蜂蜜'], ['ginger', '薑'], ['taro', '芋頭'], ['matcha', '抹茶'], ['jasmine', '茉莉'],
  ['brown sugar', '黑糖'], ['caramel', '焦糖'], ['oolong', '烏龍'], ['winter melon', '冬瓜'], ['thai', '泰式'], ['earl grey', '伯爵'],
];
const DRINKS: [string, Both][] = [
  ['milk tea', '奶茶'], ['bubble tea|boba tea|boba|pearl milk tea|bubble milk tea|boba milk tea', '珍珠奶茶'],
  ['green tea', '綠茶'], ['black tea', '紅茶'], ['fruit tea', '水果茶'], ['tea', '茶'], ['yakult green tea', ['多多綠茶', '益力多綠茶']],
  ['green milk tea', ['奶綠', '綠茶奶茶']], ['jasmine tea', ['茉莉花茶', '香片']],
  ['smoothie|slush', '冰沙'], ['juice|fruit juice', '果汁'], ['matcha|matcha tea', '抹茶'], ['milk', '牛奶'], ['soy milk|soymilk', '豆漿'],
  ['coffee', '咖啡'], ['latte', '拿鐵'], ['americano', '美式咖啡'], ['black coffee', '黑咖啡'],
  ['hot chocolate', ['熱可可', '熱朱古力']], ['water', '水'], ['coke|cola|coca cola', '可樂'],
];
/** What each is counted in, the drinks and dishes, and what one piece is counted in where "ten" means ten pieces. */
const COUNTED: [Both, [string, Both][], Both?][] = [
  [CUP, DRINKS], [BOTTLE, [['beer', '啤酒']]],
  [BOWL, [
    ['beef noodle soup|beef noodles', '牛肉麵'], ['noodle soup', '湯麵'], ['noodles', '麵'], ['wonton noodles|wonton noodle soup', ['餛飩麵', '雲吞麵']],
    ['wonton soup|wonton', ['餛飩湯', '雲吞湯']], ['hot and sour soup', '酸辣湯'], ['soup', '湯'], ['corn soup', ['玉米濃湯', '粟米湯']],
    ['braised pork rice|lu rou fan|minced pork rice', '滷肉飯'], ['chicken rice', '雞肉飯'], ['turkey rice', ['火雞肉飯', '火雞飯']], ['rice|white rice|steamed rice', '白飯'],
    ['congee|porridge|rice porridge', '粥'], ['tofu pudding|douhua', ['豆花', '豆腐花']], ['oyster vermicelli|oyster noodles', '蚵仔麵線'],
    ['mango shaved ice|mango ice', ['芒果冰', '芒果刨冰']], ['shaved ice', '刨冰'],
  ]],
  [PLATE, [
    ['fried rice', '炒飯'], ['egg fried rice', '蛋炒飯'], ['shrimp fried rice|prawn fried rice', '蝦仁炒飯'], ['fried noodles', '炒麵'],
    ['cold noodles', ['涼麵', '冷麵']], ['pork chop rice', ['排骨飯', '豬扒飯']], ['hainanese chicken rice|hainan chicken rice', '海南雞飯'],
    ['curry rice', ['咖哩飯', '咖喱飯']], ['vegetables|green vegetables', '青菜'], ['oyster omelette|oyster omelet|oyster pancake', ['蚵仔煎', '蠔餅']],
  ]],
  [PLATE, [['dumplings|boiled dumplings', ['水餃', '餃子']], ['potstickers|pot stickers|fried dumplings', '鍋貼']], EGG],
  [['份', '籠'], [['soup dumplings|xiao long bao|xiaolongbao|xlb', '小籠包']], EGG],
  [SERVING, [['sweet potato balls', ['地瓜球', '番薯波']]], EGG],
  [SERVING, [
    ['stinky tofu', '臭豆腐'], ['fried chicken', '炸雞'], ['popcorn chicken|salt and pepper chicken', '鹹酥雞'],
    ['chicken cutlet|fried chicken cutlet|chicken steak', '雞排'], ['scallion pancake|spring onion pancake|green onion pancake', '蔥油餅'],
    ['egg pancake|egg crepe|danbing|dan bing', '蛋餅'], ['fries|chips|french fries', '薯條'],
    ['toast', ['吐司', '多士']], ['sandwich|sandwiche', ['三明治', '三文治']], ['salad', ['沙拉', '沙律']], ['hot pot|hotpot', '火鍋'],
  ]],
  [PIECE, [
    ['burger|hamburger', ['漢堡', '漢堡包']], ['egg tart', ['蛋塔', '蛋撻']], ['pineapple cake', '鳳梨酥'], ['pork bun|steamed bun', ['包子', '包']],
    ['gua bao|taiwanese burger', '刈包'], ['pizza', ['披薩', '薄餅']], ['hot dog|hotdog', '熱狗'], ['ice cream', ['冰淇淋', '雪糕']],
  ]],
  [EGG, [['tea egg', '茶葉蛋'], ['egg', '蛋'], ['fried egg', ['荷包蛋', '煎蛋']]]],
];

/** How they'd like it, in the order it's said. Only one of each group: two that disagree are not an order. */
const OPTIONS: [group: string, [string, Both][]][] = [
  ['size', [['large|big', '大'], ['medium', '中'], ['small|little', ['小', '細']]]], // + 杯/碗/份
  ['sugar', [
    ['no sugar|sugar free|unsweetened|zero sugar|0 sugar', ['無糖', '走甜']], ['less sugar|less sweet|not too sweet|70 sugar', ['少糖', '少甜']],
    ['half sugar|half sweet|50 sugar', '半糖'], ['little sugar|light sugar|quarter sugar|30 sugar|25 sugar', ['微糖', '微甜']],
    ['normal sugar|regular sugar|full sugar|100 sugar', ['正常糖', '正常甜']],
  ]],
  ['ice', [
    ['no ice', ['去冰', '走冰']], ['less ice|light ice|little ice', '少冰'], ['half ice', '半冰'], ['normal ice|regular ice|full ice', '正常冰'],
    ['extra ice|more ice', '多冰'],
  ]],
  ['spice', [
    ['not spicy|no spice|no spicy|no chilli|no chili|non spicy', ['不要辣', '唔要辣']], ['little spicy|mild spicy|mild|bit spicy|little bit spicy|not too spicy|less spicy', ['小辣', '少辣']],
    ['medium spicy', '中辣'], ['spicy', '要辣'], ['very spicy|extra spicy', '大辣'],
  ]],
];
/** "with …" and "no …"; any number of them. */
const EXTRAS: [string, Both][] = [
  ['pearls|boba|bubbles|tapioca', '珍珠'], ['coconut jelly', '椰果'], ['pudding', '布丁'], ['grass jelly', ['仙草', '涼粉']], ['red bean', '紅豆'],
  ['egg|fried egg', '蛋'], ['cheese', ['起司', '芝士']], ['coriander|cilantro', ['香菜', '芫荽']], ['spring onion|scallion|green onion', '蔥'],
  ['onion', '洋蔥'], ['garlic', '蒜'], ['ginger', '薑'], ['peanuts', '花生'], ['meat', '肉'], ['beef', '牛肉'], ['pork', '豬肉'], ['chicken', '雞肉'],
  ['shrimp|prawn', '蝦'], ['vegetables|veggies', '菜'], ['milk', '牛奶'], ['sauce', '醬'], ['msg', '味精'], ['lemon', '檸檬'],
];
const PLACE: [string, Both][] = [
  ['takeaway|take away|take out|takeout|to go|to take away', ['外帶', '外賣']], ['for here|to eat here|eat in|dine in|eat here', ['內用', '堂食']],
];
const WARMTH: [string, Both][] = [['hot', '熱'], ['iced|cold', ['冰', '凍']], ['ice', ['冰', '凍']], ['warm', ['溫', '暖']]];

/** Ways to ask, which say it's an order; and words that add nothing. */
const ASKING = ['a', 'an', 'please', 'to order', 'to have', 'to get', 'get', 'order', 'gimme', 'give me', 'get me', 'let me get', 'let me have', 'lemme get', 'lemme have',
  'can you give me', 'could you give me', 'i want', 'we want', 'i wanna', 'id like', 'wed like', 'i would like', 'we would like',
  ...['can i', 'can we', 'could i', 'could we', 'may i', 'may we', 'ill', 'well', 'i will', 'we will'].flatMap((who) => ['have', 'get', 'order', 'grab', 'take', 'do'].map((verb) => `${who} ${verb}`))];
const FILLER = ['with', 'some', 'the', 'of', 'also', 'then', 'hi', 'hello', 'hey', 'thanks', 'thx', 'thank you', 'but', 'more', 'cheers', 'for me', 'for us', 'excuse me', 'sorry', 'ok', 'okay', 'um', 'uh', 'so', 'add'];
const WITH = ['with', 'with a', 'with an', 'add', 'extra', 'with extra', 'more'];
const NO = ['no', 'without', 'without the', 'without any', 'hold the', 'dont want', 'i dont want', 'i dont want any'];

/** "and" or a comma. */
const BREAK = 'and';
type Token = { type: string; english: string; text: Both; counted?: Both; each?: Both };

/** Plural → singular, near enough: the same for what's typed and what's known. */
const singular = (w: string) => (w.length > 3 ? w.replace(/([^s])s$/, '$1') : w);
const wordsOf = (text: string) => text.split(' ').filter(Boolean).map(singular);

let vocabulary: Map<string, Token> | null = null;

/** Every wording it knows → what it is. */
function load() {
  if (vocabulary) return vocabulary;
  const map = new Map<string, Token>();
  const add = (type: string, list: [string, Both][], counted?: Both, before = [''], each?: Both) => {
    for (const [ways, text] of list) {
      const all = ways.split('|');
      for (const b of before) for (const way of all) map.set(wordsOf(`${b} ${way}`).join(' '), { type, english: all[0], text, counted, each });
    }
  };
  add('asking', ASKING.map((w) => [w, '']));
  add('filler', FILLER.map((w) => [w, '']));
  add('break', [[BREAK, '']]);
  add('number', NUMBERS);
  add('counted', COUNTED_BY);
  add('flavour', FLAVOURS);
  add('warmth', WARMTH);
  for (const [counted, list, each] of COUNTED) add('item', list, counted, [''], each);
  add('with', EXTRAS, undefined, WITH);
  add('no', EXTRAS, undefined, NO);
  for (const [group, list] of OPTIONS) add(group, list);
  for (const w of ['sugar', 'ice', 'chilli', 'chili']) for (const no of NO) map.set(`${no} ${w}`, map.get(`no ${w}`)!);
  add('place', PLACE);
  return (vocabulary = map);
}

const MAX_WORDS = 6;

/** "no milk tea" isn't tea with no milk: the milk belongs to a dish or drink that goes on after it. */
function cutsADish(words: string[], from: number, length: number): boolean {
  const known = load();
  const kind = (a: number, b: number) => known.get(words.slice(a, b).join(' '))?.type;
  const end = from + length;
  if (!['with', 'no'].includes(kind(from, end)!)) return false;
  for (let start = from + 1; start < end; start++) {
    for (let stop = end + 1; stop <= Math.min(words.length, end + MAX_WORDS); stop++) {
      if (kind(start, stop) === 'item' || (kind(start, end) === 'flavour' && kind(end, stop) === 'item')) return true;
    }
  }
  return false;
}

/** What was typed as things it knows, longest wording first; null if any word isn't one. */
function read(typed: string): Token[] | null {
  let text = typed.toLowerCase().replace(/[,;&+]/g, ` ${BREAK} `).replace(/['’]s\b/g, ' is').replace(/['’]/g, '').replace(/\bw\//g, 'with ').replace(/\bsug[eu]r\b/g, 'sugar')
    .replace(/(\d)\s*x\b/g, '$1 ').replace(/\bx\s*(\d)/g, '$1 ').replace(/[^a-z0-9 ]+/g, ' ');
  // "can i please just get": these can be anywhere, so they're taken out first.
  const polite = /\b(please|pls|plz)\b/.test(text);
  text = text.replace(/\b(please|pls|plz|just)\b/g, ' ');
  const words = wordsOf(polite ? `please ${text}` : text);
  const known = load();
  const out: Token[] = [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(MAX_WORDS, words.length - i);
    while (n > 0 && (!known.has(words.slice(i, i + n).join(' ')) || cutsADish(words, i, n))) n--;
    if (!n) return null;
    out.push(known.get(words.slice(i, i + n).join(' '))!);
    i += n;
  }
  return out;
}

/** One dish or drink and everything said about it. `one`: at most one of each kind (its number, sugar, size…). */
interface Line { one: Map<string, Token>; flavours: Token[]; extras: Token[] }

/** Sorts what was typed into dishes; null when it contradicts itself or could be read two ways. */
function sort(list: Token[]): { lines: Line[]; place?: Token; asked: boolean } | null {
  const newLine = (): Line => ({ one: new Map(), flavours: [], extras: [] });
  const lines = [newLine()];
  let place: Token | undefined;
  let asked = false;
  /** Another dish comes before the next number or "and": what's in between is about that one. */
  const dishNext = (from: number) => {
    const next = list.slice(from).find((x) => ['item', 'number', 'break'].includes(x.type));
    return next?.type === 'item';
  };
  for (const [i, x] of list.entries()) {
    let line = lines[lines.length - 1];
    const before = list[i - 1];
    if (x.type === 'item' && before?.type === 'item') return null; // "boba milk": one drink it doesn't know
    // "no sugar and ice": no ice.
    if (x.english === 'ice' && before?.type === 'break' && list[i - 2]?.english.startsWith('no ')) return null;
    const starts = x.type === 'item' || x.type === 'flavour' || (['number', 'break'].includes(x.type) && dishNext(i + 1));
    if (line.one.has('item') && starts) {
      // "no coriander and egg": no egg, or an egg as well?
      const said = list.slice(0, i).reverse().find((y) => y.type !== 'filler' && y.type !== 'break');
      const next = list.slice(i).find((y) => y.type !== 'filler' && y.type !== 'break')!;
      if (['with', 'no'].includes(said!.type) && load().has(`no ${wordsOf(next.english).join(' ')}`)) return null;
      lines.push(line = newLine());
    }
    if (x.type === 'asking') asked = true;
    else if (x.type === 'with' || x.type === 'no') line.extras.push(x);
    else if (x.type === 'flavour') line.flavours.push(x);
    else if (x.type === 'place') { if (place) return null; place = x; }
    else if (x.type !== 'filler' && x.type !== 'break') {
      if (line.one.has(x.type)) return null;
      line.one.set(x.type, x);
    }
  }
  return { lines, place, asked };
}

/** One dish as it's said: how many, what, then how they'd like it. */
function say({ one, flavours, extras }: Line, pick: (b: Both) => string): string {
  const item = one.get('item');
  const unit = item ? pick(one.get('counted')?.text ?? (one.has('number') ? item.each : undefined) ?? item.counted!) : '';
  const text = (type: string) => pick(one.get(type)?.text ?? '');
  return [
    item && `${text('number') || '一'}${unit}${text('warmth')}${flavours.map((f) => pick(f.text)).join('')}${pick(item.text).replace(/^果(?=汁)/, flavours.length ? '' : '果')}`,
    [
      one.has('size') && text('size') + unit,
      ...['sugar', 'ice', 'spice'].map(text),
      ...extras.filter((e) => e.type === 'with').map((e) => `加${pick(e.text)}`),
      ...extras.filter((e) => e.type === 'no').map((e) => pick(['不要', '唔要']) + pick(e.text)),
    ].filter(Boolean).join('、'),
  ].filter(Boolean).join('，');
}

/** "milk teas", "sandwiches"; "fried rice" and "stinky tofu" stay as they are. */
const plural = (name: string) => (/(rice|tofu|chicken|s)$/.test(name) ? name : `${name.replace(/ch$/, 'che')}s`);

/** What was understood, to check against what was meant. */
function inEnglish({ one, flavours, extras }: Line): string {
  const name = (type: string) => one.get(type)?.english;
  const many = name('number') && name('number') !== 'one';
  const item = name('item');
  return [
    item && [
      name('number') ?? 'one', name('counted')?.replace(' ', many ? 's ' : ' '), name('warmth'), ...flavours.map((f) => f.english),
      many && !one.has('counted') ? plural(item) : item,
    ].filter(Boolean).join(' '),
    ...OPTIONS.map(([group]) => name(group)),
    ...extras.map((e) => `${e.type} ${e.english}`),
  ].filter(Boolean).join(', ');
}

/** The order that was typed, or null when it isn't one it's sure of. Needs loadDictionary() first. */
export function findOrder(typed: string): Order | null {
  const fixed = () => { const f = didYouMean(typed); return f && read(f); };
  const list = read(typed) ?? fixed();
  const order = list && sort(list);
  if (!order) return null;
  const { lines, place, asked } = order;

  const dishes = lines.filter((l) => l.one.has('item'));
  const about = (l: Line, types: string[]) => types.some((type) => l.one.has(type));
  if (dishes.length ? dishes.length < lines.length : about(lines[0], ['number', 'counted', 'warmth', 'size']) || lines[0].flavours.length) return null;
  // Hot, iced and flavours are for drinks: "hot" noodles might mean spicy.
  if (dishes.some((l) => ![CUP, BOTTLE].includes(l.one.get('item')!.counted!) && (l.one.has('warmth') || l.flavours.length))) return null;
  // Just a dish's name ("milk tea") is a dictionary search, unless the dictionary hasn't got it ("chicken rice").
  if (dishes.length < 2 && !lines.some((l) => l.extras.length || l.flavours.length || about(l, ['sugar', 'ice', 'spice', 'size']) || (l.one.has('item') && (asked || place || about(l, ['number', 'warmth']) || !exactEnglish(l.one.get('item')!.english))))) return null;

  const write = (pick: (b: Both) => string) =>
    `${dishes.length ? '我要' : ''}${lines.map((l) => say(l, pick)).join(pick(['，還有', '，同埋']))}${place ? `，${pick(place.text)}` : ''}。`;
  const english = [lines.map(inEnglish).join(' + '), place?.english].filter(Boolean).join(', ');
  return { english: english[0].toUpperCase() + english.slice(1), taiwan: write(taiwan), cantonese: write(cantonese) };
}
