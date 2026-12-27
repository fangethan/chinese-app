// Loads the 10 MB dictionary.
jest.setTimeout(30000);
import { mandarinReading } from '../../src/content/course/verify';
import { cardMeaning, loadDictionary, segment } from '../../src/lookup/dictionary';
import { jyutpingInSentence, jyutpingOf } from '../../src/lookup/cantonese';
import { bare, findChinese, findPhrases } from '../../src/lookup/phrasebook';
import { TRAVEL_PHRASES } from '../../src/lookup/travelPhrases';

beforeAll(() => loadDictionary());

const HAN = /\p{Script=Han}/u;

test.each([
  ['where is the bathroom', "Where's the toilet?"],
  ['wheres the loo', "Where's the toilet?"],
  ['Where’s the washroom?', "Where's the toilet?"],
  ['where the toilet at', "Where's the toilet?"],
  ['how much is this', 'How much is this?'],
  ['how much', 'How much is this?'],
  ['hey how much does this cost pls', 'How much is this?'],
  ['can i have the bill', 'The bill, please'],
  ['can we get the check please', 'The bill, please'],
  ['i wanna pay', 'The bill, please'],
  ['im allergic to peanuts', "I'm allergic to peanuts"],
  ['i dont eat meat', "I don't eat meat"],
  ['no ice', 'No ice'],
  ['i don’t want ice', 'No ice'],
  ['could u speak slower', 'Please speak more slowly'],
  ['i dont understand', "I don't understand"],
  ['how do i get to the mrt', 'How do I get to the metro station?'],
  ['gimme a fork', 'Do you have a fork?'],
  ['where is the toliet', "Where's the toilet?"],
  ['ive lost my passport', 'I lost my passport'],
  ['table for 2', 'A table for two'],
  ['how much is this one', 'How much is this?'],
  ['wheres the nearest toilet', 'Is there a toilet nearby?'],
  ['u take card?', 'Can I pay by card?'],
  ['call an ambulence', 'Please call an ambulance'],
])('"%s" finds "%s"', (typed, english) => {
  expect(findPhrases(typed).exact?.english).toBe(english);
});

test.each([
  ['洗手间在哪里', "Where's the toilet?"],
  ['洗手間在哪裡？', "Where's the toilet?"], // as Taiwan writes it
  ['洗手間喺邊度', "Where's the toilet?"],
  ['洗手间喺边度', "Where's the toilet?"], // Cantonese in simplified characters
  ['可唔可以碌卡', 'Can I pay by card?'],
  ['洗手間喺樓上', undefined], // only like a phrase
])('Chinese "%s" finds "%s"', (typed, english) => {
  expect(findChinese(typed)?.english).toBe(english);
});

// Sentences people really wrote, which used to get a phrase that says something else.
test.each([
  'i want to go', 'you have to go', 'do you have to go', // not "to go" (takeaway)
  "it's spicy", "it's far from here", 'this seat is taken', 'there is a fork', 'the hospital is near here', // said, not asked
  'am i pregnant', 'is it too spicy', 'do i have a fever', // asked, not said
  'can you give me a lift', 'do this', 'i lost', 'be good', 'see you', 'where is the coffee', 'what does this do', 'what can i get you',
  "I'm uninjured", // not a misspelled "injured"
  'and so', // a lesson asks "And 尚未?"
])('"%s" is left to the translator', (typed) => {
  expect(findPhrases(typed).exact?.english).toBeUndefined();
});

test.each([
  ['Excuse me.', 'Excuse me'], // not the lessons' "Waiter!"
  ["I'd like some help, please", 'Can you help me?'], // not "Help!"
  ['can we get some help', 'Can you help me?'],
  ["I'd like to go there", 'I want to go there'],
  ["I don't speak Chinese", "I don't speak Chinese"],
  ['does anyone here speak english', 'Does anyone speak English?'],
  ["it's too big", "It's too big"],
  ['May I sit here?', 'Can I sit here?'], // "yes" to "Is anyone sitting here?" would mean no
  ['my phone is dead', 'My phone is dead'],
  ["i'm locked out of my room", "I'm locked out of my room"],
  ['i just threw up', 'I threw up'],
  ['i was robbed', 'I was robbed'],
])('"%s" finds its own phrase, "%s"', (typed, english) => {
  expect(findPhrases(typed).exact?.english).toBe(english);
});

// Small extra words around a phrase don't change what's asked.
test.each([
  ['is there wifi here', 'Do you have free Wi-Fi?'],
  ['what time do you close today?', 'What time do you close?'],
  ['do you have a room for tonight', 'Do you have a room?'],
  ['i need a doctor right now', 'I need to see a doctor'],
  ['how do i get to the airport from here', 'How do I get to the airport?'],
  ['can you call a taxi for me', 'Can you call me a taxi?'],
  ['can you take a photo for us', 'Can you take a photo of us?'],
  ['can i have the bill thanks', 'The bill, please'],
  ['Excuse me, where’s the toilet?', "Where's the toilet?"],
  ['sorry, do you speak english here', 'Do you speak English?'],
  ['excuse me wheres the toliet', "Where's the toilet?"], // misspelled too
  ['is there an atm here', 'Is there an ATM nearby?'],
  ['turn right here', 'Turn right'], // not "turn"
  ['does this have nuts', 'Does this have nuts in it?'],
  ['does it contain any peanuts', 'Does this have peanuts in it?'],
  ['is there pork in it', 'Does this have pork in it?'],
])('"%s" finds "%s", extra words and all', (typed, english) => {
  expect(findPhrases(typed).exact?.english).toBe(english);
});

test.each([
  ['can i sit here', 'Can I sit here?'], ['can i leave my luggage here today', 'Can I leave my luggage here?'], ['how are you today', 'How are you today?'],
  ['excuse me', 'Excuse me'], ['ok thanks', 'OK, thanks.'],
  ['why now', undefined], ['good thanks', undefined], ['ok good', undefined], ['is there room for us', undefined], ['me too', undefined], ['what time do you open tomorrow', undefined], ['is there a bathroom in the room', undefined],
])('extra words that say something are kept: "%s" finds "%s"', (typed, english) => {
  expect(findPhrases(typed).exact?.english).toBe(english);
});

test('lesson phrases are in the phrasebook too, in both languages', () => {
  expect(findPhrases('nice to meet you').exact).toEqual({ english: 'Nice to meet you.', mandarin: '很高兴认识你', cantonese: expect.stringMatching(/識/) });
});

test('a near miss is offered to pick from, never given as the answer', () => {
  const r = findPhrases("i'm allergic to sesame");
  expect(r.exact).toBeUndefined();
  expect(r.close.length).toBeGreaterThan(0);
  expect(r.close.length).toBeLessThanOrEqual(3);
  expect(r.close.every((p) => /allergic/.test(p.english))).toBe(true);
});

test('"not" is never lost: the opposite phrase is not offered', () => {
  const said = (q: string) => { const r = findPhrases(q); return [r.exact, ...r.close].map((p) => p?.english); };
  expect(said('i need a bag')).not.toContain("I don't need a bag");
  expect(said('i eat meat')).not.toContain("I don't eat meat");
});

test.each(['porridge', 'my cat likes tuna', 'my sister is getting married in june', '', '???'])('"%s" matches nothing', (typed) => {
  expect(findPhrases(typed)).toEqual({ exact: undefined, close: [] });
});

describe('travel phrases', () => {
  test('no English wording belongs to two phrases', () => {
    const clash = TRAVEL_PHRASES.flatMap(([ways]) => ways
      .filter((w) => findPhrases(w).exact?.english !== ways[0])
      .map((w) => `${w} → ${findPhrases(w).exact?.english}, expected ${ways[0]}`));
    expect(clash).toEqual([]);
  });

  test('are made of dictionary words, with a reading for every character', () => {
    const bad = TRAVEL_PHRASES.map(([ways]) => findPhrases(ways[0]).exact!).flatMap((p) => [
      ...[p.mandarin, p.cantonese].flatMap((x) => segment(x).filter((s) => !s.entry && HAN.test(s.word)).map((s) => `${p.english}: ${s.word}`)),
      ...segment(p.cantonese).filter((s) => HAN.test(s.word) && !jyutpingOf(s.word)).map((s) => `${p.english}: no jyutping for ${s.word}`),
    ]);
    expect(bad).toEqual([]);
  });

  // A saved phrase is practised with mandarinReading and jyutpingOf. 不 and 个 may be said lightly or in full.
  test('are practised with the tones on their cards', () => {
    const words = (text: string) => segment(bare(text)).filter((s) => s.entry);
    const full = (roman: string) => roman.replace(/\bbu5\b/g, 'bu4').replace(/\bge5\b/g, 'ge4');
    const differ = TRAVEL_PHRASES.map(([ways]) => findPhrases(ways[0]).exact!).filter((p) => !/[a-z]/i.test(p.mandarin)).flatMap((p) => {
      const card = words(p.mandarin).map((s) => s.entry!.pinyin.toLowerCase()).join(' ');
      const practice = mandarinReading(bare(p.mandarin)).join(' ');
      const said = jyutpingInSentence(words(p.cantonese).map((s) => s.word)).join(' ');
      return [
        ...(full(card) === full(practice) ? [] : [`${p.mandarin} ${card}, practised as ${practice}`]),
        ...(said === jyutpingOf(bare(p.cantonese)) ? [] : [`${p.cantonese} ${said}, practised as ${jyutpingOf(bare(p.cantonese))}`]),
      ];
    });
    expect(differ).toEqual([]);
  });

  test('every word card has a meaning', () => {
    const blank = TRAVEL_PHRASES.map(([ways]) => findPhrases(ways[0]).exact!).flatMap((p) => (['mandarin', 'cantonese'] as const)
      .flatMap((lang) => segment(p[lang]).filter((s) => s.entry && !s.number && !cardMeaning(s.entry, [], lang)).map((s) => s.word)));
    expect(blank).toEqual([]);
  });

  test('Mandarin shown is Simplified; the Taiwan line is Traditional', () => {
    const p = findPhrases('where is the toilet').exact!;
    expect([p.mandarin, p.taiwan]).toEqual(['洗手间在哪里？', '洗手間在哪裡？']);
    expect(findPhrases('what is this').exact!.mandarin).toBe('这是什么？');
  });

  // Written Chinese read aloud isn't how anyone speaks Cantonese.
  test('Cantonese is spoken Cantonese, without Mandarin-only words', () => {
    expect(TRAVEL_PHRASES.filter(([, , c]) => /[是在不沒們他她這那嗎吃喝看說]|什麼|的(?!士)/.test(c)).map(([w]) => w[0])).toEqual([]);
  });
});
