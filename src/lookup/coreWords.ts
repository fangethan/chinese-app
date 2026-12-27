import type { Language } from '../types';

/** Plainer words to try, likeliest first: "cherries" → cherry, "apples" → apple, "hoping" → hope (not hop), "asked" → ask, "running" → run. */
export const plainForms = (word: string): string[] => ([
  [/(ies|ied)$/, 'y'], [/([^s])s$/, '$1'], [/es$/, ''], [/(ing|ed)$/, 'e'], [/(ing|ed)$/, ''], [/(.)\1(ing|ed)$/, '$1'],
] as [RegExp, string][]).filter(([end]) => end.test(word)).map(([end, plain]) => word.replace(end, plain)).filter((plain) => plain.length > 2);

/** English without what's joined on: "I'm" → I, "what's" → what. */
export const unjoined = (text: string) => text.replace(/'(m|re|s|ve|ll|d)\b/g, '');

/**
 * What people say for everyday English (several: best first), put first in a search. For what assets/dict/everyday.dict,
 * made from people's translations, doesn't have or gets wrong. Where Taiwan has its own word it comes first, as in
 * travelPhrases.ts, then the lessons' one. Not checked by a native speaker.
 */
export const EVERYDAY_ANSWERS = new Map(`
okay=行,没问题; alright=好; see you=再见; sorry=对不起; i=我; your=你的; her=她的,她; hers=她的; their=他们的; how is=怎么样; how are=怎么样; what time=几点; how long=多久
there is=有; there are=有; only=只有,只; very=很; around=附近; near=附近; next to=旁边; in front of=前面; except=除了; during=期间; this place=这里; both=都; next=下个
a little=一点; a bit=一点; more=多,更; is=是; was=是; were=是; am=是; has=有; had=有; will=会; would=会; could=可以; went=去; gone=去; came=来; get=拿,得到; got=有; gave=给
given=给; take=拿,坐; took=拿; taken=拿; made=做; done=做; did=做; saw=看见; seen=看见; look=看; heard=听见; said=说; spoke=说; told=告诉; knew=知道; think=觉得,想
thought=觉得; felt=觉得; want=要,想要; hate=讨厌; wish=希望; taught=教; wrote=写; ate=吃; eaten=吃; drank=喝; bought=买; sold=卖; pay=付钱; paid=付钱; spend=花钱; spent=花钱
save=省钱,救; send=寄,送; sent=寄; brought=带; carry=带; kept=留; wait=等; ran=跑; drive=开车; drove=开车; flew=飞; sat=坐; stood=站; slept=睡觉; wake up=醒来; woke=醒来
clean=干净,打扫; change=换; broke=打破; broken=坏了; lose=丢; found=找到; forgot=忘记; understood=明白; met=见面; stay=住; order=点; check=检查; text=短信; lent=借; turn=转
turn left=左转; turn right=右转; follow=跟; won=赢; threw=扔; caught=抓; drop=掉; hold=拿; hurt=疼; shower=洗澡; take a photo=拍照; get on=上车; get off=下车
check in=入住; check out=退房; fall=摔倒; fell=摔倒; grew=长大; chose=选; measure=量; apologise=道歉; greet=打招呼; practise=练习; organise=组织; print=打印; scan=扫描
charge=充电; record=录音; smoke=抽烟; stole=偷; stolen=偷; cheat=骗; boil=煮; fry=炸; steam=蒸; grill=烤; build=建; built=建; hire=租; swam=游泳; sing=唱歌; plane=飞机
aeroplane=飞机; suitcase=行李箱; bathroom=洗手间; lift=电梯; stairs=楼梯; metro=捷运,地铁; bus=公车,公共汽车; station=车站; bus stop=公车站; platform=月台; ferry=渡轮; transfer=转车
delay=延误; delayed=延误; seatbelt=安全带; petrol=汽油; timetable=时间表; traffic light=红绿灯; immigration=移民; departure=出发; arrival=到达; boarding=登机; gate=登机口,门
terminal=航站楼; post office=邮局; police station=警察局; way=路,方法; tour=旅游; booking=预订; deposit=押金; front desk=前台; snack=小吃; shrimp=虾; prawn=虾; crab=螃蟹
clam=蛤蜊; lamb=羊肉; bacon=培根; hot pot=火锅; kiwi=奇异果; guava=芭乐,番石榴; lychee=荔枝; durian=榴莲; passionfruit=百香果; dragonfruit=火龙果; pumpkin=南瓜; radish=萝卜
seaweed=海带; ginger=姜; chilli=辣椒; sauce=酱; oil=油; flavour=味道; yoghurt=优格,酸奶; cereal=麦片; burger=汉堡; fried rice=炒饭; fried noodles=炒面; beef noodles=牛肉面
spring roll=春卷; pineapple cake=凤梨酥; shaved ice=刨冰; ice cream=冰淇淋; bubble tea=珍珠奶茶; green tea=绿茶; soy milk=豆浆; orange juice=橙汁; coke=可乐
drinking water=饮用水; mineral water=矿泉水; alcohol=酒; whisky=威士忌; vegetarian=吃素; allergy=过敏; portion=份; delivery=外送,外卖; takeaway=外带,打包; cafe=咖啡馆
coffee shop=咖啡馆; bill=账单; tissue=纸巾; frozen=冷冻; crispy=脆; tender=嫩; greasy=油腻; oily=油腻; drunk=喝醉; starving=饿; card=卡; discount=打折; sale=打折; bargain=讲价
exchange=兑换; dress=连衣裙; glasses=眼镜; jewellery=首饰; jewelry=首饰; pyjamas=睡衣; grey=灰色; colour=颜色; department store=百货公司; book shop=书店; bookshop=书店
hiking=爬山; view=风景; performance=表演; show=表演; theatre=剧院; firework=烟花; centre=中心; harbour=港口; building=大楼; air conditioner=冷气,空调; air conditioning=冷气,空调
aircon=冷气,空调; fridge=冰箱; kettle=水壶; curtain=窗帘; couch=沙发; wardrobe=衣柜; hairdryer=吹风机; iron=熨斗,铁; rubbish=垃圾; socket=插座; power bank=行动电源,充电宝; wifi=无线网络
photo=照片; pic=照片; signature=签名; pen=笔; tape=胶带; sick=生病,不舒服; ill=生病; pain=疼; fever=发烧; diarrhoea=拉肚子; injured=受伤; motion sickness=晕车; carsick=晕车
sunburn=晒伤; chemist=药局,药店; painkiller=止痛药; band aid=创可贴; bandaid=创可贴; face mask=口罩; mask=口罩; toilet paper=卫生纸; sanitary pad=卫生巾; pad=卫生巾; baby formula=奶粉
conditioner=护发素; teeth=牙齿; feet=脚; later=以后,等一下; after=以后; before=以前; soon=马上; morning=早上; last night=昨晚; holiday=假期; min=分钟; cool=凉快,酷; humid=潮湿
temperature=温度; star=星星; moon=月亮; women=女人; guy=男生; kid=孩子; mum=妈妈; mom=妈妈; grandfather=爷爷; grandmother=奶奶; uncle=叔叔; aunt=阿姨; family=家人; relative=亲戚
granddaughter=孙女; coworker=同事; neighbour=邻居; housemate=室友; scam=骗局; news=新闻; great=太好了; nice=好; awesome=棒; fantastic=棒; amazing=了不起; fast=快; quick=快
hard=难,硬; annoyed=烦; delighted=高兴; confident=自信; smart=聪明; kind=善良; gentle=温柔; skinny=瘦; loud=大声; tight=紧; loose=松; double=双; weird=奇怪; unlucky=倒霉
foreign=外国; helpful=有用; careful=小心; dead=死,没电; good luck=好运; stomach=肚子; ice water=冰水; come in=进来; turn on=打开; turn off=关; hold on=等一下; put on=穿
try on=试穿; look for=找; wait for=等; listen to=听; go to=去; going to=要; want to=想要,想; need to=要; have to=要; im=我; ive=我; youre=你; u=你; dont=不,不要
didnt=没,没有; doesnt=不; cant=不能; wont=不会; isnt=不是; wasn't=不是; weren't=不是; couldn't=不能; wouldn't=不会; shouldn't=不该; hasn't=没有; gonna=会; wanna=想要; gotta=要
km=公里; kilometre=公里; taiwan=台湾; taichung=台中; tainan=台南; hualien=花莲; hong kong=香港; america=美国; england=英国; bigger=大; smaller=小; cheaper=便宜; slower=慢
faster=快; earlier=早; longer=长; closer=近; get to=到; get home=到家; grow up=长大; grew up=长大; half past=半; there was=有; there were=有; is there=有
are there=有; first time=第一次; lost my=丢; left my=忘记; weather like=天气; going to the=去; nah=不; take a pic=拍照; take a picture=拍照; take photos=拍照
how's=怎么样; hows=怎么样; fine=好,没事; book a=预订; suck=糟糕; you guys=你们; not=不,没有; let me know=告诉; see a doctor=看医生; wrong way=走错; fan=风扇; remote=遥控器; tie=领带
closet=衣柜; difficulty=困难; function=功能; off=关; up=上; into=进; over=超过; adapter=适配器; pizza=披萨; sweet and sour=糖醋; hungover=宿醉; host=主人; of course=当然
excuse me=不好意思,请问; how come=为什么; like this=喜欢,这样; scooter=机车,摩托车; swimsuit=泳衣; kidney=肾; rash=皮疹; fracture=骨折; itchy=痒; pavement=人行道; footpath=人行道
favour=帮忙; cosy=舒适; humour=幽默; behaviour=行为; aren't=不是; don't=不,不要; doesn't=不; didn't=没,没有; isn't=不是; can't=不能; won't=不会; there's=有; some=一些; a few=几个
at=在; in=在; for=给; may i get=我要; can i get=我要; can i have=我要; could i get=我要; could i have=我要; may i have=我要; i would like=我要; i'd like=我要; i want=我要
i will have=我要; i'll have=我要; less ice=少冰; little ice=少冰; light ice=少冰; no ice=去冰; without ice=去冰; less sugar=少糖; less sweet=少糖; light sugar=少糖
half sugar=半糖; half sweet=半糖; no sugar=无糖; sugar free=无糖; without sugar=无糖; take away=外带,打包; take out=外带,打包; how much=多少钱; how much is it=多少钱
how much is this=多少钱; do not=不,不要; does not=不; did not=没,没有; cannot=不能; can not=不能; will not=不会; pay for=付钱; where is=在哪里; where's=在哪里; where are=在哪里
wheres=在哪里; how far=多远; how far is=多远; too expensive=太贵了; a lot=很多; a lot of=很多; lots of=很多; many=很多; favourite=最喜欢的; favorite=最喜欢的; yours=你的; his=他的
our=我们的; ours=我们的; theirs=他们的; let's=我们; lets=我们; i don't know=不知道; don't know=不知道; idk=不知道; dunno=不知道; don't forget=别忘了; are you free=你有空吗
phone number=电话号码; stomach ache=肚子疼; stomachache=肚子疼; tummy ache=肚子疼; nobody=没有人; no one=没有人; sore throat=喉咙痛; let's go=走吧; lets go=走吧
braised pork rice=卤肉饭; cough medicine=止咳药; disagree=不同意; worse=更糟; worst=最差; not yet=还没; isn't working=坏了; isnt working=坏了; not working=坏了
doesn't work=坏了; meeting a=见面; meeting my=见面; meeting up=见面; meet up=见面; get married=结婚; getting married=结婚; open=开,打开; looking for=找; grab=拿; mean=意思
sister=姐姐,妹妹; brother=哥哥,弟弟; next month=下个月; feel dizzy=头晕; well=好; anymore=不再,再; raining heavily=大雨; running late=迟到; blocked=堵; used to=以前; kms=公里
something=东西; this one=这个; that one=那个; which one=哪个; hes=他; theyre=他们; theres=有; rap=说唱; interpret=口译,翻译; speaker=音箱; tablet=平板电脑,药片; hip=臀部; zip=拉链
mortgage=房贷; defence=防守; honour=荣誉; humidity=湿度; bonus=奖金; spicy=辣; straw=吸管; sandals=凉鞋; perfume=香水; tampon=卫生棉条; hostel=青年旅舍; cable=电缆; drizzle=小雨
steep=陡; outdated=过时; swollen=肿; knives=刀; wolves=狼; comedy=喜剧; gallery=画廊; expression=表情; sticky=黏; cruise=游轮; jetlag=时差; wet wipes=湿巾; loyal=忠诚
look tired=累; father=爸爸,父亲; mother=妈妈,母亲; angry=生气; sad=难过; britain=英国; hotel=饭店,酒店,旅馆; better=更好; sometimes=有时候; feel=觉得,感觉; east=东,东边; west=西,西边
south=南,南边; north=北,北边; all right=好; bye=再见,拜拜; porridge=粥; congee=粥; umbrella=雨伞,伞; walk=走路,走; vegetable=蔬菜,菜; my=我的; mine=我的; thing=东西,事情
test=考试,测试; hi=你好,嗨; snow=下雪,雪; milk=牛奶; juice=果汁
taxi=计程车,出租车; cab=计程车,出租车; subway=捷运,地铁; mrt=捷运; metro station=捷运站; subway station=捷运站; mrt station=捷运站; air con=冷气,空调; ac=冷气,空调
pharmacy=药局,药店; drugstore=药局,药店; convenience store=便利商店,便利店; atm=提款机,取款机; plastic bag=塑胶袋,塑料袋; guesthouse=民宿; takeout=外带,打包; dine in=内用
eat in=内用; for here=内用; bento=便当; lunch box=便当; fries=薯条; chips=薯条,薯片; instant noodles=泡面,方便面; potato=马铃薯,土豆; pineapple=凤梨,菠萝; cheese=起司,奶酪
yogurt=优格,酸奶; insect repellent=防蚊液; mosquito repellent=防蚊液; bug spray=防蚊液
`.trim().split(/[;\n]/).map((row): [string, string[]] => {
  const [english, chinese] = row.trim().split('=');
  return [english, chinese.split(',')];
}));

/** Answers above with an entry of their own: the dictionaries have none, or start with something else (坏了 "shoot!"). */
export const OWN_ENTRIES = new Map([
  ['我要', '我要', 'wo3 yao4', "I want; I'll have"],
  ['少冰', '少冰', 'shao3 bing1', 'less ice'],
  ['少糖', '少糖', 'shao3 tang2', 'less sugar'],
  ['半糖', '半糖', 'ban4 tang2', 'half sugar'],
  ['多少钱', '多少錢', 'duo1 shao5 qian2', 'how much (money)?'],
  ['在哪里', '在哪裡', 'zai4 na3 li3', 'where is …?'],
  ['多远', '多遠', 'duo1 yuan3', 'how far?'],
  ['太贵了', '太貴了', 'tai4 gui4 le5', 'too expensive'],
  ['很多', '很多', 'hen3 duo1', 'a lot; many'],
  ['最喜欢的', '最喜歡的', 'zui4 xi3 huan5 de5', 'favourite'],
  ['我的', '我的', 'wo3 de5', 'my'],
  ['你的', '你的', 'ni3 de5', 'your'],
  ['他的', '他的', 'ta1 de5', 'his'],
  ['她的', '她的', 'ta1 de5', 'her'],
  ['我们的', '我們的', 'wo3 men5 de5', 'our'],
  ['他们的', '他們的', 'ta1 men5 de5', 'their'],
  ['不知道', '不知道', 'bu4 zhi1 dao5', "don't know"],
  ['别忘了', '別忘了', 'bie2 wang4 le5', "don't forget"],
  ['你有空吗', '你有空嗎', 'ni3 you3 kong4 ma5', 'are you free?'],
  ['电话号码', '電話號碼', 'dian4 hua4 hao4 ma3', 'phone number'],
  ['肚子疼', '肚子疼', 'du4 zi5 teng2', 'stomach ache'],
  ['喉咙痛', '喉嚨痛', 'hou2 long2 tong4', 'sore throat'],
  ['止咳药', '止咳藥', 'zhi3 ke2 yao4', 'cough medicine'],
  ['坏了', '壞了', 'huai4 le5', 'broken'],
  ['没有人', '沒有人', 'mei2 you3 ren2', 'nobody'],
  ['走吧', '走吧', 'zou3 ba5', "let's go"],
  ['还没', '還沒', 'hai2 mei2', 'not yet'],
  ['不同意', '不同意', 'bu4 tong2 yi4', 'to disagree'],
  ['更好', '更好', 'geng4 hao3', 'better'],
  ['更糟', '更糟', 'geng4 zao1', 'worse'],
  ['最差', '最差', 'zui4 cha4', 'worst'],
  ['卤肉饭', '滷肉飯', 'lu3 rou4 fan4', 'braised pork on rice'],
  ['公车站', '公車站', 'gong1 che1 zhan4', 'bus stop'],
  ['捷运站', '捷運站', 'jie2 yun4 zhan4', 'metro station'],
  ['饭店', '飯店', 'fan4 dian4', 'hotel'],
  ['机车', '機車', 'ji1 che1', 'scooter'],
  ['便当', '便當', 'bian4 dang1', 'lunch box, bento'],
].map(([simplified, traditional, pinyin, english]) => [simplified, { simplified, traditional, pinyin, english: [english] }]));

/** The everyday reading of common characters that have several (CC-CEDICT lists the rarer one first for some). */
export const PREFERRED_READING: Record<string, string> = {
  行: 'xing2', 着: 'zhe5', 了: 'le5', 的: 'de5', 得: 'de5', 地: 'di4', 还: 'hai2', 都: 'dou1', 为: 'wei4',
  和: 'he2', 要: 'yao4', 会: 'hui4', 只: 'zhi3', 重: 'zhong4', 便: 'bian4', 乐: 'le4', 中: 'zhong1',
  种: 'zhong3', 发: 'fa1', 少: 'shao3', 看: 'kan4', 教: 'jiao1', 没: 'mei2', 长: 'chang2', 好: 'hao3',
  大: 'da4', 觉: 'jue2', 数: 'shu4', 空: 'kong1', 干: 'gan4', 台: 'tai2', 差: 'cha4', 相: 'xiang1', 当: 'dang1',
  吗: 'ma5', 嗎: 'ma5', 雨: 'yu3', 卡: 'ka3', 处: 'chu4', 處: 'chu4', 吐: 'tu4',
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
    救命: 'help!', 报警: 'to call the police', 烦: 'to bother', 吐: 'to vomit', 抢: 'to rob, to grab', 快: 'soon, fast',
    回: 'to go back, to reply', 饭店: 'hotel, restaurant', 餐厅: 'restaurant', 房: 'room, house', 晚: 'night, late', 地方: 'place',
    多: 'many, how', 最后: 'last, finally', 纸巾: 'tissue', 密码: 'password', 提款机: 'ATM', 安全: 'safe', 气喘: 'asthma',
    和: 'and, with', 别: "don't", 没: "not, haven't", 不会: "won't, can't", 了: 'done, now', 过: 'done before, to pass', 会: 'can, will',
    就: 'then, just', 则: 'then', 正: 'right now', 着: 'ongoing', 得: "shows how it's done", 把: 'puts the object first', 们: 'makes it plural',
    儿: 'word ending', 啊: 'softens the tone', 啦: 'softens the tone', 呗: 'softens the tone', 呢: 'how about…?, softens the tone',
    咋: 'how, why', 哪: 'which', 哪儿: 'where', 有没有: 'is there?, do you have?', 过得: 'to be doing', 让: 'to let, to make', 跟: 'with, like',
    由: 'by, from', 来自: 'from', 到: 'to, to arrive', 离: 'away from', 比: 'than, to compare', 最: 'most', 超: 'super', 挺: 'quite', 好: 'good, very',
    里: 'inside', 外面: 'outside', 前: 'before, in front', 后: 'after, behind', 左: 'left', 右: 'right', 左右: 'about, left and right',
    处: 'place', 面: 'side, noodles', 点: "o'clock, a bit, to order", 分: 'minute, to divide', 分钟: 'minute', 时间: 'time', 周日: 'Sunday',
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
    枝: 'measure word', 幅: 'measure word', 幾遠: 'how far', 次: 'times', 袋: 'bag', 房: 'room', 打劫: 'to rob',
    餐廳: 'restaurant', 晚: 'night, late', 地方: 'place', 紙巾: 'tissue', 密碼: 'password', 提款機: 'ATM', 安: 'safe', 枱: 'table', 唔到: "can't",
    折: 'discount', 素: 'vegetarian food', 升降機: 'lift', 班車: 'bus or train', 傷: 'injury',
  },
};

/**
 * Dictionary words that everyday sentences nearly always mean as two: 想开 is "to get over it", but 我想开一个账户 is
 * "I'd like to open an account". With |, only before that character: 有时 "sometimes" isn't in 有时间 "to have time".
 */
export const TWO_WORDS = new Set([
  '想开', '想開', '不想', '点水', '點水', '国人', '國人', '八九', '一二', '长时', '長時', '有无', '有無', '不成', '到了', '不行了', '好走',
  '我去', '学好', '學好', '没电', '沒電', '招人', '明天见', '明天見', '你呢', '好想', '好清', '去飲', '收得', '人嚟', '有时|间', '有時|間',
  '那是', '有多', '对虾', '對蝦', '有空|房', '很好|吃',
]);
