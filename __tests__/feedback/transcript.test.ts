import { transcriptOutcome as outcome } from '../../src/feedback/transcript';
import type { Language } from '../../src/types';

/** Reads the text as Mandarin unless the test says Cantonese. */
const transcriptOutcome = (heard: string, want: string, lang: Language = 'mandarin') => outcome(heard, want, lang);

const pass = { accuracy: 100, errorType: 'None' };
const close = { accuracy: 80, errorType: 'None' };
const miss = { accuracy: 0, errorType: 'Mispronunciation' };

test('exact match (punctuation ignored) passes every char', () => {
  expect(transcriptOutcome('你好。', '你好')).toEqual({ ok: true, perSyllable: [pass, pass], heard: '你好', raw: '你好。' });
});
test('same length marks only the wrong char', () => {
  expect(transcriptOutcome('你 都', '你好')).toEqual({ ok: true, perSyllable: [pass, miss], heard: '你都', raw: '你 都' });
});
test('a dropped char fails only that char', () => {
  expect(transcriptOutcome('你', '你好')).toEqual({ ok: true, perSyllable: [pass, miss], heard: '你', raw: '你' });
});
test('an extra char (a filler, a particle) doesn\'t fail the rest', () => {
  expect(per(transcriptOutcome('嗯没关系啊', '没关系'))).toEqual([pass, pass, pass]);
});
test('chars must still come in order', () => {
  expect(per(transcriptOutcome('好你', '你好'))).toEqual([pass, miss]);
});
test('empty transcript fails every char', () => {
  expect(transcriptOutcome('', '事')).toEqual({ ok: true, perSyllable: [miss], heard: '', raw: '' });
});

const per = (o: ReturnType<typeof transcriptOutcome>) => { if (!o.ok) throw new Error('not ok'); return o.perSyllable; };

test('digits from the recognizer count as the Chinese numerals they stand for', () => {
  expect(per(transcriptOutcome('8', '八'))[0].errorType).toBe('None');
  expect(per(transcriptOutcome('10', '十'))[0].errorType).toBe('None');
  expect(per(transcriptOutcome('23', '二十三')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('1个', '一个')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('9', '八'))[0].errorType).toBe('Mispronunciation');
});

test('a heard "2" matches 两/兩 (two of something), but not inside a bigger number', () => {
  expect(per(transcriptOutcome('2个', '两个')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('2個', '兩個', 'cantonese')).every((r) => r.errorType === 'None')).toBe(true);
  expect(per(transcriptOutcome('2', '二'))[0].errorType).toBe('None');
  expect(per(transcriptOutcome('12个', '两个')).every((r) => r.errorType === 'None')).toBe(false);
});

test('everyday spellings of the same word count (喇/啦, 呀/啊, 嘢/野, 哋/地, 週/周, 伙記/夥計, 埋單/買單)', () => {
  const ok = (heard: string, want: string, lang: Language = 'cantonese') => per(transcriptOutcome(heard, want, lang)).every((r) => r.errorType === 'None');
  expect(ok('太貴啦', '太貴喇')).toBe(true);
  expect(ok('係咪啊', '係咪呀')).toBe(true);
  expect(ok('乜野', '乜嘢')).toBe(true);
  expect(ok('我地', '我哋')).toBe(true);
  expect(ok('周末', '週末')).toBe(true);
  expect(ok('夥計', '伙記')).toBe(true);
  expect(ok('買單', '埋單')).toBe(true);
  expect(ok('好未', '好呀')).toBe(false); // a different word still fails
});

test('the raw transcript is kept (open answers match against it, e.g. "2" for 两)', () => {
  const o = transcriptOutcome('我有2个哥哥。', '我有一个哥哥');
  expect(o.ok && o.raw).toBe('我有2个哥哥。');
});

test('same-sound Cantonese spellings dictation uses: 中意/鐘意 for 鍾意, 面 for 麵', () => {
  const ok = (heard: string, want: string, lang: Language = 'cantonese') => per(transcriptOutcome(heard, want, lang)).every((r) => r.errorType === 'None');
  expect(ok('我中意睇書', '我鍾意睇書')).toBe(true);
  expect(ok('鐘意', '鍾意')).toBe(true);
  expect(ok('我想食面', '我想食麵')).toBe(true);
});

test('same-sound spellings: 他/她 (both tā), and the Cantonese particles 啦 喎 囉 㗎 as dictation writes them', () => {
  const ok = (heard: string, want: string, lang: Language = 'cantonese') => per(transcriptOutcome(heard, want, lang)).every((r) => r.errorType === 'None');
  expect(ok('他想买鞋子', '她想买鞋子', 'mandarin')).toBe(true);
  expect(ok('要食藥喇', '要食藥啦')).toBe(true);
  expect(ok('聽日會落雨喔', '聽日會落雨喎')).toBe(true);
  expect(ok('八十蚊咯', '八十蚊囉')).toBe(true);
  expect(ok('包早餐架', '包早餐㗎')).toBe(true);
  expect(ok('她', '你', 'mandarin')).toBe(false);
});

test('Hong Kong spellings dictation also uses: 支 for 枝, 訓 for 瞓, 翻 for 返, 俾 for 畀', () => {
  const ok = (heard: string, want: string, lang: Language = 'cantonese') => per(transcriptOutcome(heard, want, lang)).every((r) => r.errorType === 'None');
  expect(ok('要一支', '要一枝')).toBe(true);
  expect(ok('你幾點訓覺', '你幾點瞓覺')).toBe(true);
  expect(ok('翻工', '返工')).toBe(true);
  expect(ok('俾錢', '畀錢')).toBe(true); // lessons write the standard 畀; dictation often types 俾
});

describe('sounds are matched by how they are read, not by the character (tones are judged from pitch)', () => {
  const ok = (heard: string, want: string, lang: Language) => per(transcriptOutcome(heard, want, lang)).map((r) => r.errorType === 'None');
  test('Mandarin: a wrong tone or a same-sounding character still has the right sound', () => {
    expect(ok('马', '妈', 'mandarin')).toEqual([true]);
    expect(ok('在见', '再见', 'mandarin')).toEqual([true, true]);
  });
  test('Mandarin: a different consonant and vowel still fails', () => {
    expect(ok('字', '路', 'mandarin')).toEqual([false]);
    expect(ok('你都吗', '你会吗', 'mandarin')).toEqual([true, false, true]);
  });
  test('Cantonese: n and l are one sound, as most of Hong Kong says them (a native 李 is heard as 你, 男 as 蓝)', () => {
    expect(per(transcriptOutcome('你', '李', 'cantonese'))).toEqual([pass]);
    expect(per(transcriptOutcome('蓝', '男', 'cantonese'))).toEqual([pass]);
    expect(per(transcriptOutcome('兰', '男', 'cantonese'))).toEqual([{ accuracy: 80, errorType: 'None' }]);
    expect(per(transcriptOutcome('来', '奶'))[0].accuracy).toBeLessThan(100); // not in Mandarin
  });
  test('Cantonese: simplified characters (SenseVoice writes them) match the course’s traditional ones', () => {
    expect(ok('唔该', '唔該', 'cantonese')).toEqual([true, true]);
    expect(ok('对唔住', '對唔住', 'cantonese')).toEqual([true, true, true]);
    expect(ok('多街', '多謝', 'cantonese')).toEqual([true, false]);
  });
});

describe('close enough: the recogniser itself mishears a third of a native speaker’s single syllables', () => {
  test('the same consonant or the same vowel counts, but is not 100', () => {
    expect(per(transcriptOutcome('顶', '景'))).toEqual([close]); // a native 景, 沙 and 您 were heard like this
    expect(per(transcriptOutcome('伤', '沙'))).toEqual([close]);
    expect(per(transcriptOutcome('你好', '您好'))).toEqual([close, pass]);
    expect(per(transcriptOutcome('时', '史', 'cantonese'))).toEqual([pass]);
    expect(per(transcriptOutcome('知', '詩', 'cantonese'))).toEqual([close]);
    expect(per(transcriptOutcome('冇', '唔', 'cantonese'))).toEqual([close]); // a hum on its own is always heard like this
    expect(per(transcriptOutcome('y', '魚', 'cantonese'))).toEqual([close]); // the check writes jyu as in English
    expect(per(transcriptOutcome('四', '唔', 'cantonese'))).toEqual([{ accuracy: 0, errorType: 'Mispronunciation' }]);
  });
  test('at most half of a phrase may be only close', () => {
    expect(per(transcriptOutcome('没光写', '没关系'))).toEqual([pass, close, close]);
    expect(per(transcriptOutcome('米老', '你好'))).toEqual([miss, miss]);
  });
  test('it sometimes spells a word out in pinyin: that is read as sounds', () => {
    expect(per(transcriptOutcome('wenping', '文凭'))).toEqual([pass, pass]);
    expect(per(transcriptOutcome('zhen荣g', '阵容'))).toEqual([pass, pass]);
    expect(per(transcriptOutcome('b', '爸'))).toEqual([close]);
  });
});
