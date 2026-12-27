// Loads the 10 MB dictionary.
jest.setTimeout(30000);
import { loadDictionary, segment } from '../../src/lookup/dictionary';
import { jyutpingOf } from '../../src/lookup/cantonese';
import { findPhrases } from '../../src/lookup/phrasebook';

beforeAll(() => loadDictionary());
const order = (typed: string) => { const p = findPhrases(typed).exact; return p && [p.taiwan, p.cantonese]; };

const PEACH = ['我要一杯蜜桃烏龍奶茶，少糖、少冰。', '我要一杯蜜桃烏龍奶茶，少甜、少冰。'];
const NOODLES = ['我要兩碗牛肉麵，不要香菜。', '我要兩碗牛肉麵，唔要芫荽。'];

describe('the same order is the same Chinese, wherever the words were in the English', () => {
  test.each([
    'one peach oolong milk tea less sugar less ice',
    'could i have one peach ooling milk tea less sugar less ice',
    'less ice less sugar peach oolong milk tea please',
    'can i please get a peach oolong milk tea with less ice and less sugar',
    "i'd like a less sugar, less ice peach oolong milk tea",
    'peach oolong milk tea, less sugar, less ice, one please',
    'excuse me, can i have a peach oolong milk tea less sugar less ice',
    'ok sorry, one peach oolong milk tea less sugar less ice for us thanks',
  ])('%s', (typed) => expect(order(typed)).toEqual(PEACH));

  test.each([
    'can i get two beef noodle soups no coriander',
    'no coriander beef noodle soup, two please',
    'two bowls of beef noodle soup without cilantro',
    'beef noodle soup x2, hold the coriander',
    '2x beef noodles i dont want coriander',
  ])('%s', (typed) => expect(order(typed)).toEqual(NOODLES));
});

test.each([
  ['chicken rice', '我要一碗雞肉飯。', '我要一碗雞肉飯。'], // the dictionary only has "chicken in rice wine"
  ['iced milk tea', '我要一杯冰奶茶。', '我要一杯凍奶茶。'],
  ['1 Hainanese chicken rice', '我要一份海南雞飯。', '我要一碟海南雞飯。'],
  ['1 Hanaineese chicken rice', '我要一份海南雞飯。', '我要一碟海南雞飯。'],
  ['two curry rice', '我要兩份咖哩飯。', '我要兩碟咖喱飯。'],
  ['a turkey rice', '我要一碗火雞肉飯。', '我要一碗火雞飯。'],
  ['a large bubble tea half sugar no ice', '我要一杯珍珠奶茶，大杯、半糖、去冰。', '我要一杯珍珠奶茶，大杯、半糖、走冰。'],
  ['milk tea 50% sugar', '我要一杯奶茶，半糖。', '我要一杯奶茶，半糖。'],
  ['milk tea with pearls', '我要一杯奶茶，加珍珠。', '我要一杯奶茶，加珍珠。'],
  ['less sugar less ice', '少糖、少冰。', '少甜、少冰。'],
  ['soup dumplings to go', '我要一份小籠包，外帶。', '我要一籠小籠包，外賣。'],
  ['ten dumplings', '我要十顆水餃。', '我要十隻餃子。'],
  ['two plates of dumplings', '我要兩份水餃。', '我要兩碟餃子。'],
  ['strawberry smoothie', '我要一杯草莓冰沙。', '我要一杯士多啤梨冰沙。'],
  ['milk tea less suger', '我要一杯奶茶，少糖。', '我要一杯奶茶，少甜。'],
  ['a bottle of water', '我要一瓶水。', '我要一支水。'],
  ['fried rice, a little spicy, no egg', '我要一份炒飯，小辣、不要蛋。', '我要一碟炒飯，少辣、唔要蛋。'],
  ['two milk teas less sugar and one beef noodle soup no spring onion', '我要兩杯奶茶，少糖，還有一碗牛肉麵，不要蔥。', '我要兩杯奶茶，少甜，同埋一碗牛肉麵，唔要蔥。'],
  ['can i have one more milk tea', '我要一杯奶茶。', '我要一杯奶茶。'],
  ['lemme get another beer thx', '我要一瓶啤酒。', '我要一支啤酒。'],
  ['milk tea and beef noodle soup', '我要一杯奶茶，還有一碗牛肉麵。', '我要一杯奶茶，同埋一碗牛肉麵。'],
  ['beef noodle soup w/ an egg but not spicy', '我要一碗牛肉麵，不要辣、加蛋。', '我要一碗牛肉麵，唔要辣、加蛋。'],
  ['a matcha tea and an orange juice', '我要一杯抹茶，還有一杯柳橙汁。', '我要一杯抹茶，同埋一杯橙汁。'],
  ['two cold beers', '我要兩瓶冰啤酒。', '我要兩支凍啤酒。'],
  ['a hotdog', '我要一個熱狗。', '我要一個熱狗。'],
  ['one juice', '我要一杯果汁。', '我要一杯果汁。'],
  ['egg fried rice with egg', '我要一份蛋炒飯，加蛋。', '我要一碟蛋炒飯，加蛋。'],
  ['one hot coffee and a no ice lemon tea takeaway', '我要一杯熱咖啡，還有一杯檸檬茶，去冰，外帶。', '我要一杯熱咖啡，同埋一杯檸檬茶，走冰，外賣。'],
])('%s', (typed, taiwan, cantonese) => expect(order(typed)).toEqual([taiwan, cantonese]));

test('says in English what it understood', () => {
  expect(findPhrases('no coriander beef noodle soup, two pls').exact!.english).toBe('Two beef noodle soups, no coriander');
  expect(findPhrases('2 bowls of beef noodle soup').exact!.english).toBe('Two bowls of beef noodle soup');
  expect(findPhrases('two beers').exact!.english).toBe('Two beers');
  expect(findPhrases('two curry rice').exact!.english).toBe('Two curry rice');
  expect(findPhrases('two milk teas, no ice').exact!.mandarin).toBe('我要两杯奶茶，去冰。');
});

// A wrong dish is worse than no sentence.
test.each([
  'milk tea', // a dictionary search
  'can i get a taxi',
  'can i get the price',
  'one crocodile soup',
  'i am allergic to milk tea',
  'do you have milk tea',
  'milk tea less sugar half sugar',
  'beef noodle soup no coriander and egg', // no egg, or an egg too?
  'hot beef noodle soup', // hot, or spicy?
  'two please',
  'peach please',
  'no milk tea',
  'milk tea no sugar and ice', // no ice, not iced
  'brown sugar boba milk please',
  'i dont want milk tea',
  'no lemon tea',
  'without beef noodle soup please',
  "the coffee's cold", // a complaint, not an iced coffee
  'the water’s warm',
])('no order: %s', (typed) => expect(findPhrases(typed).exact?.taiwan ?? '').not.toMatch(/^我要.*[杯碗份]|加|不要/));

test('phrases that already had an answer keep it', () => {
  expect(findPhrases('no ice').exact!.english).toBe('No ice');
  expect(findPhrases('bubble tea').exact!.taiwan).toBe('我要一杯珍珠奶茶。');
});

test('is made of dictionary words, with a Cantonese reading for each', () => {
  const typed = ['two hot jasmine milk teas with coconut jelly', 'winter melon tea', 'stinky tofu', 'oyster omelette', 'egg tart', 'tea egg', 'pork chop rice'].map((x) => `${x} please`);
  const bad = typed.flatMap((q) => {
    const p = findPhrases(q).exact!;
    return [...segment(p.mandarin), ...segment(p.cantonese)].filter((x) => /\p{Script=Han}/u.test(x.word) && (!x.entry || !jyutpingOf(x.entry.traditional))).map((x) => `${q}: ${x.word}`);
  });
  expect(bad).toEqual([]);
});
