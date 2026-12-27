import type { Language } from '../types';

/**
 * Everyday Mandarin words (roughly HSK 1–2 level) that should come first in English search,
 * so "what" finds 什么 and "eat" finds 吃 before rarer synonyms. Simplified characters.
 */
export const CORE_WORDS = new Set(`
爱 八 爸爸 杯子 北京 本 不 不客气 菜 茶 吃 出租车 打电话 大 的 点 电脑 电视 电影 东西 都 读 对不起 多 多少 儿子 二 饭店 飞机 分钟 高兴 个 工作 狗 汉语 好 号 喝 和 很 后面 回 会 几 家 叫 今天 九 开 看 看见 块 来 老师 了 冷 里 六 吗 妈妈 买 猫 没 没关系 米饭 名字 明天 哪 哪儿 那 呢 能 你 年 女儿 朋友 漂亮 苹果 七 前面 钱 请 去 热 人 认识 三 商店 上 上午 少 谁 什么 十 时候 是 书 水 水果 睡觉 说 四 岁 他 她 太 天气 听 同学 喂 我 我们 五 喜欢 下 下午 下雨 先生 现在 想 小 小姐 些 写 谢谢 星期 学生 学习 学校 一 一点儿 衣服 医生 医院 椅子 有 月 在 再见 怎么 怎么样 这 中国 中午 住 桌子 字 昨天 坐 做
吧 白 百 帮助 报纸 比 别 宾馆 长 唱歌 出 穿 次 从 错 打篮球 大家 到 得 等 弟弟 第一 懂 对 房间 非常 服务员 高 告诉 哥哥 给 公共汽车 公司 贵 过 还 孩子 好吃 黑 红 欢迎 回答 机场 鸡蛋 件 教室 姐姐 介绍 进 近 就 觉得 咖啡 开始 考试 可能 可以 课 快 快乐 累 离 两 零 路 旅游 卖 慢 忙 每 妹妹 门 面条 男 您 牛奶 女 旁边 跑步 便宜 票 妻子 起床 千 铅笔 晴 去年 让 日 上班 身体 生病 生日 时间 事情 手表 手机 说话 送 虽然 但是 它 踢足球 题 跳舞 外 完 玩 晚上 往 为什么 问 问题 西瓜 希望 洗 小时 笑 新 姓 休息 雪 颜色 眼睛 羊肉 药 要 也 一起 一下 已经 意思 因为 所以 阴 游泳 右边 鱼 远 运动 再 早上 丈夫 找 着 真 正在 知道 准备 走 最 左边
早 晚 饿 渴 饱 冰 甜 辣 咸 酸 汤 粥 面包 米 肉 牛肉 猪肉 鸡 鸡肉 蔬菜 早饭 午饭 晚饭 筷子 碗 勺子 杯 瓶 厕所 洗手间 银行 超市 地铁 火车 车站 路口 左 右 前 后 上面 下面 里面 外面 头 手 脚 嘴 耳朵 肚子 疼 舒服 生气 难过 累了 帮 找到 知道 明白 喜欢 不要 没有 好的 对 不对 多少钱 你好 早上好 晚安 请问 一样 不一样 这里 那里 哪里 怎么办
啤酒 火 房子 东 西 老 旧 鞋 什么时候 冰箱 厨房 饭 酒 葡萄酒 果汁 可乐 菜单 买单 结账 南 北
`.split(/\s+/).filter(Boolean));

/**
 * Conversational English with no good exact gloss in CC-CEDICT ("yes" is only listed under the formal 唯):
 * these everyday answers are put first, in this order, with their dictionary reading.
 */
export const EVERYDAY_ANSWERS: Record<string, { word: string; pinyin: string }[]> = {
  yes: [{ word: '是的', pinyin: 'shi4 de5' }, { word: '对', pinyin: 'dui4' }],
  no: [{ word: '不', pinyin: 'bu4' }, { word: '不是', pinyin: 'bu4 shi4' }],
  okay: [{ word: '行', pinyin: 'xing2' }, { word: '没问题', pinyin: 'mei2 wen4 ti2' }],
  ok: [{ word: '行', pinyin: 'xing2' }, { word: '没问题', pinyin: 'mei2 wen4 ti2' }],
  bye: [{ word: '再见', pinyin: 'zai4 jian4' }, { word: '拜拜', pinyin: 'bai2 bai2' }],
  sorry: [{ word: '对不起', pinyin: 'dui4 bu5 qi3' }],
  coke: [{ word: '可乐', pinyin: 'ke3 le4' }],
  burger: [{ word: '汉堡', pinyin: 'han4 bao3' }],
  'fried rice': [{ word: '炒饭', pinyin: 'chao3 fan4' }],
  'ice cream': [{ word: '冰淇淋', pinyin: 'bing1 qi2 lin2' }],
};

/** The everyday reading of common characters that have several (CC-CEDICT lists the rarer one first for some). */
export const PREFERRED_READING: Record<string, string> = {
  行: 'xing2', 着: 'zhe5', 了: 'le5', 的: 'de5', 得: 'de5', 地: 'di4', 还: 'hai2', 都: 'dou1', 为: 'wei4',
  和: 'he2', 要: 'yao4', 会: 'hui4', 只: 'zhi3', 重: 'zhong4', 便: 'bian4', 乐: 'le4', 中: 'zhong1',
  种: 'zhong3', 发: 'fa1', 少: 'shao3', 看: 'kan4', 教: 'jiao1', 没: 'mei2', 长: 'chang2', 好: 'hao3',
  大: 'da4', 觉: 'jue2', 数: 'shu4', 空: 'kong1', 干: 'gan4', 台: 'tai2', 差: 'cha4', 相: 'xiang1', 当: 'dang1',
  吗: 'ma5', 嗎: 'ma5', 雨: 'yu3', 卡: 'ka3', 处: 'chu4', 處: 'chu4',
};

/**
 * What little words mean in a sentence, where the lessons don't teach them and the dictionary starts with another
 * sense (在 "to exist", 張 "to open up"). Mandarin in simplified characters, Cantonese in traditional.
 */
export const EVERYDAY_MEANINGS: Record<Language, Record<string, string>> = {
  mandarin: {
    在: 'at, in', 请: 'please', 给: 'to give, for', 吗: 'question word', 位: 'measure word', 张: 'measure word', 条: 'measure word',
    钱: 'money', 我的: 'my', 对: 'right, to', 太: 'too', 意思: 'meaning', 一次: 'once', 往: 'towards', 被: 'by', 几: 'how many, a few',
    第: 'number', 上: 'on, up', 下: 'next, down', 一直: 'straight, all the time', 一点: 'a bit', 别的: 'other', 地图: 'map', 搭: 'to ride',
    点餐: 'to order food', 内用: 'to eat in', 听不懂: "can't understand", 冷气: 'air conditioning', 看医生: 'to see a doctor',
    救命: 'help!', 报警: 'to call the police', 烦: 'to bother',
    和: 'and, with', 别: "don't", 没: "not, haven't", 不会: "won't, can't", 了: 'done, now', 过: 'done before, to pass', 会: 'can, will',
    就: 'then, just', 则: 'then', 正: 'right now', 着: 'ongoing', 得: "shows how it's done", 把: 'puts the object first', 们: 'makes it plural',
    儿: 'word ending', 啊: 'softens the tone', 啦: 'softens the tone', 呗: 'softens the tone', 呢: 'how about…?, softens the tone',
    咋: 'how, why', 哪: 'which', 哪儿: 'where', 有没有: 'is there?, do you have?', 过得: 'to be doing', 让: 'to let, to make', 跟: 'with, like',
    由: 'by, from', 来自: 'from', 到: 'to, to arrive', 离: 'away from', 比: 'than, to compare', 最: 'most', 超: 'super', 挺: 'quite', 好: 'good, very',
    里: 'inside', 外面: 'outside', 前: 'before, in front', 后: 'after, behind', 左: 'left', 右: 'right', 左右: 'about, left and right',
    处: 'place', 面: 'side, noodles', 点: "o'clock, a bit", 分: 'minute, to divide', 分钟: 'minute', 时间: 'time', 周日: 'Sunday',
    块: 'dollars, piece', 本: 'measure word, this', 口: 'measure word, mouth', 名: 'measure word, name', 班: 'measure word, class',
    首: 'measure word, first', 间: 'measure word, between', 顿: 'measure word', 一家: 'one', 折: 'discount', 免: 'no need, free of',
    不错: 'not bad, good', 棒: 'great', 爽: 'great', 酷: 'cool', 差: 'bad, short of', 特别: 'special, especially', 严重: 'serious',
    随便: 'whatever you like', 开: 'to open, to drive', 打: 'to hit, to play', 带: 'to bring', 拿: 'to take, to hold', 收: 'to accept, to receive',
    赶: 'to hurry, to catch', 修: 'to repair', 治: 'to treat', 调: 'to adjust', 指: 'to point', 填: 'to fill in', 充: 'to charge', 待: 'to stay',
    望: 'to look', 背: 'back, to recite', 告诉: 'to tell', 准备: 'to get ready', 从事: 'to work in', 输入: 'to type in', 否认: 'to deny',
    借用: 'to borrow', 徒步: 'to hike', 咱们: 'we', 同学: 'classmate', 叔叔: 'uncle', 阿姨: 'aunt', 王: 'Wang', 店: 'shop', 卡: 'card',
    网: 'network, internet', 线: 'line', 表: 'form, watch', 剧: 'TV drama', 信息: 'message', 玩意: 'thing', 特色: 'speciality',
    交通: 'transport, traffic', 捷运: 'metro', 班车: 'bus or train',
    // Kept whole after another word: 去|台湾, not 去台 "to go to Taiwan" + 湾 "bay".
    台湾: 'Taiwan', 台北: 'Taipei', 台中: 'Taichung', 台南: 'Tainan', 台东: 'Taitung',
  },
  cantonese: {
    唔該: 'please, thank you', 點: "how, o'clock", 有冇: 'is there?, do you have?', 畀: 'to give, for', 咗: 'done', 緊: 'in progress', 得: 'can',
    嘅: "of, 's", 位: 'measure word', 張: 'measure word', 條: 'measure word', 部: 'measure word', 架: 'measure word', 支: 'measure word',
    本: 'measure word', 把: 'measure word', 對: 'right, to', 太: 'too', 意思: 'meaning', 一次: 'once', 行: 'to walk', 走: 'to leave, without',
    平: 'cheap', 細: 'small', 訂: 'to book', 卡: 'card', 碌: 'to swipe', 飛: 'ticket, to fly', 咩: 'what', 係咩: 'is what', 唔係幾: 'not very',
    落單: 'to order', 增值: 'to top up', 我嘅: 'my', 嚟: 'to come', 晒: 'all', 諗: 'to think', 電: 'electricity', 幾: 'quite, how many',
    上: 'on, up', 下: 'next, down, a bit', 一直: 'straight, all the time', 冷氣: 'air conditioning', 救命: 'help!', 報警: 'to call the police',
    煩: 'to bother', 好食: 'delicious', 啲: 'a bit, some', 食肉: 'to eat meat', 果仁: 'nut', 外賣: 'take-away', 火燭: 'fire!', 張飛: 'ticket',
    幾號: 'which number', 蕩失路: 'to get lost',
    同: 'and, with', 好: 'very, good', 好貴: 'very expensive', 仲: 'still, also', 就: 'then, just', 則: 'then', 會: 'will', 最: 'most',
    過: 'done before, to pass', 過得: 'to be doing', 定: 'or', 由: 'from, by', 在: 'at, in', 喺度: 'here', 度: 'place, degrees', 處: 'place',
    前: 'before, in front', 後: 'after, behind', 出面: 'outside', 外面: 'outside', 左右: 'about, left and right', 時間: 'time', 耐: 'long time',
    啱啱: 'just now', 呢: 'this, how about…?', 哩: 'this', 呢啲: 'these', 你嘅: 'your', 呀: 'softens the tone', 啊: 'softens the tone',
    啦: 'softens the tone', 囉: 'softens the tone', 喇: 'done, now', 嘞: 'done, now', 了: 'done, now', 㗎: 'adds emphasis', 喎: 'adds emphasis',
    嗎: 'question word', 咋: 'only', 吓: 'a bit', 將: 'puts the object first', 咪: "don't", 點呀: 'how is it?', 話: 'to say', 做: 'to do',
    整: 'to make, to fix', 搵: 'to look for', 攞: 'to take, to get', 俾: 'to give, to let', 收: 'to accept, to receive', 退: 'to return',
    慳: 'to save', 鍾: 'to like', 請: 'please, to invite', 打: 'to hit, to play', 搭: 'to ride', 望: 'to look', 影: 'to take photos',
    指: 'to point', 填: 'to fill in', 調: 'to adjust', 覆: 'to reply', 背: 'back, to recite', 入嚟: 'to come in', 輸入: 'to type in',
    準備: 'to get ready', 否認: 'to deny', 掛念: 'to miss', 相: 'photo', 戲: 'film, show', 包: 'bag, to include', 店: 'shop', 表: 'form, watch',
    樓: 'floor, flat', 蚊: 'dollars', 戶口: 'bank account', 王: 'Wong', 細路: 'child', 同學: 'classmate', 叔叔: 'uncle', 姨: 'aunt',
    遠足: 'hiking', 交通: 'transport, traffic', 迷失: 'lost', 爛: 'broken, bad', 差: 'bad, short of', 酷: 'cool', 嚴重: 'serious',
    冇事: 'fine, no worries', 餸: 'dish', 嘢食: 'food', 首: 'measure word, first', 間: 'measure word', 套: 'measure word, set',
    枝: 'measure word', 幅: 'measure word',
  },
};

/**
 * Dictionary words that everyday sentences nearly always mean as two: 想开 is "to get over it", but 我想开一个账户 is
 * "I'd like to open an account". With |, only before that character: 有时 "sometimes" isn't in 有时间 "to have time".
 */
export const TWO_WORDS = new Set([
  '想开', '想開', '不想', '点水', '點水', '国人', '國人', '八九', '一二', '长时', '長時', '有无', '有無', '不成', '到了', '不行了', '好走',
  '我去', '学好', '學好', '没电', '沒電', '招人', '明天见', '明天見', '你呢', '好想', '好清', '去飲', '收得', '人嚟', '有时|间', '有時|間',
]);
