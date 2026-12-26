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
  吗: 'ma5', 嗎: 'ma5',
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
  },
  cantonese: {
    唔該: 'please, thank you', 點: "how, o'clock", 有冇: 'is there?, do you have?', 畀: 'to give, for', 咗: 'done', 緊: 'in progress', 得: 'can',
    嘅: "of, 's", 位: 'measure word', 張: 'measure word', 條: 'measure word', 部: 'measure word', 架: 'measure word', 支: 'measure word',
    本: 'measure word', 把: 'measure word', 對: 'right, to', 太: 'too', 意思: 'meaning', 一次: 'once', 行: 'to walk', 走: 'to leave, without',
    平: 'cheap', 細: 'small', 訂: 'to book', 卡: 'card', 碌: 'to swipe', 飛: 'ticket, to fly', 咩: 'what', 係咩: 'is what', 唔係幾: 'not very',
    落單: 'to order', 增值: 'to top up', 我嘅: 'my', 嚟: 'to come', 晒: 'all', 諗: 'to think', 電: 'electricity', 幾: 'quite, how many',
    上: 'on, up', 下: 'next, down', 一直: 'straight, all the time', 冷氣: 'air conditioning', 救命: 'help!', 報警: 'to call the police',
    煩: 'to bother', 好食: 'delicious', 啲: 'a bit, some', 食肉: 'to eat meat', 果仁: 'nut', 外賣: 'take-away', 火燭: 'fire!', 張飛: 'ticket',
    幾號: 'which number', 蕩失路: 'to get lost',
  },
};
