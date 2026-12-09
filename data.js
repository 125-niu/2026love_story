// ============================================================
// 恋爱宇宙 · 内容配置
// 你只需要改这个文件（或网站里的「管理设置」），所有内容都在这里。
// 每一项都可以在网站里直接添加 / 编辑 / 删除，不用碰代码。
// ============================================================
window.CONFIG = {
  meta: { version: 2 },

  // ── 基础信息 ──
  herName: "檀可妮",
  myName: "刘玉衡",
  startDate: "2026-05-06T00:00:00+08:00",

  // ── 答案门（公开托管时挡住陌生人）──
  accessGate: {
    enabled: true,
    question: "我们在一起的日子是哪一天？",
    answer: "2026年5月6日",
    answers: ["2026.5.6", "5月6日", "5.6"],
    hintWrong: "不对哦，再想想我们的事"
  },

  // ── 封面文案 ──
  cover: {
    title: "给小檀宝宝的宇宙",
    subtitle: "从遇见你那天起，所有的星星都有了名字。",
    enterText: "进入我们的故事"
  },

  // ── 总览左半的中英短句（一行中文，一行英文；想换就改这里）──
  hub: {
    notes: [
      { cn: "有你的地方，就是宇宙的中心。", en: "WHEREVER YOU ARE IS THE CENTRE OF IT ALL" },
      { cn: "我们把日子一天天数着，也一天天留着。", en: "WE COUNT THE DAYS — AND WE KEEP THEM" },
      { cn: "慢慢挑，每个角落都为你留着一盏灯。", en: "TAKE YOUR TIME · A LIGHT IS ON IN EVERY CORNER" }
    ]
  },

  // 首页情话
  homeNote: "这是我们共同走过的每一天",

  // ── 纪念日（大大小小值得记住的日子）──
  // repeat: "yearly" 每年重复 | "once" 仅一次
  anniversaries: [
    { date: "2026-05-06", title: "我们在一起的日子", emoji: "💞", repeat: "yearly", desc: "故事开始的那天" },
    { date: "2026-06-01", title: "第一次约会", emoji: "☕", repeat: "yearly", desc: "" },
    { date: "2026-08-15", title: "第一次一起旅行", emoji: "🧳", repeat: "once", desc: "" },
    { date: "2027-05-06", title: "一周年", emoji: "🎂", repeat: "once", desc: "第一个周年纪念" }
  ],

  // ── 未来倒计时（见面、旅行、生日……）──
  countdowns: [
    { date: "2027-01-01", title: "一起跨年", emoji: "🎆", desc: "新的一年，第一眼还是你" },
    { date: "2027-05-06", title: "一周年倒计时", emoji: "🌙", desc: "365 天，一天都没少" }
  ],

  // ── 照片墙 ──
  // 每张照片是一张挂在弧形长廊上的卡；左右拖动浏览，点一张放大。
  photos: [],

  // ── 恋爱记忆 · 点滴（每天的故事，可配多张照片）──
  // author: "我" 或 "她"，表示这天是谁写下的
  moments: [
    {
      date: "2026-05-06",
      author: "我",
      title: "故事的开始",
      text: "今天，我们在一起了。想把这些小小的瞬间都记下来，以后一天一天翻给你看。",
      photos: []
    }
  ],

  // ── 心情（我的心情 / 她的心情，分开记录）──
  // { date, who: "我" | "她", mood: "😊", text: "一句话" }
  moods: [],

  // ── 悄悄话（想对你说，但没说出口的话）──
  letters: [
    {
      date: "2026-05-06",
      title: "第一封",
      from: "我",
      text: "有些话当面说不出口，就写在这里。等你哪天心情不好，记得来翻一翻。"
    }
  ],

  // ── 恋爱清单（一起做过 / 还没做的事）──
  checklist: [
    { text: "一起看一次日出", done: true },
    { text: "去海边走走", done: false },
    { text: "一起做一顿饭", done: false },
    { text: "看一场演唱会", done: false },
    { text: "去你想去的城市旅行", done: false },
    { text: "拍一组我们的照片", done: false }
  ],

  // ── 心愿单（礼物 / 想去的地方 / 想做的事）──
  // who: "我" 是我的心愿，"她" 是她的心愿，"我们" 是一起的心愿
  wishes: [
    { text: "一起住一次有落地窗的房子", category: "想做的事", who: "我们", price: 0, done: false, date: "" },
    { text: "一条你喜欢的项链", category: "礼物", who: "我", price: 0, done: false, date: "" },
    { text: "去一次海边看日落", category: "想去的地方", who: "我们", price: 0, done: false, date: "" }
  ],

  // ── 我们的歌 ──
  songs: [
    { title: "You Are My Sunshine", artist: "Jimmie Davis", why: "你说过很喜欢的一首歌", url: "" },
    { title: "Perfect", artist: "Ed Sheeran", why: "想和你跳一支舞的那首", url: "" }
  ],

  // ── 一起看的电影 ──
  // status: 想看 / 在看 / 已看
  movies: [
    { title: "你的名字", status: "已看", rating: 5, note: "第一次一起看的电影" },
    { title: "花束般的恋爱", status: "想看", rating: 0, note: "" }
  ],

  // ── 情话库（首页每天自动换一句）──
  quotes: [
    { text: "宇宙再大，也不过是你回眸时，我眼里的光。", by: "我" },
    { text: "喜欢你，是我这辈子最不后悔的冲动。", by: "我" },
    { text: "别人问我为什么总在笑，我说，因为想到你了。", by: "我" },
    { text: "你是我平淡日子里的糖，也是我认真生活的理由。", by: "我" },
    { text: "想把所有的好天气都留给你。", by: "我" },
    { text: "世界很大，幸好我的世界里有一个你。", by: "我" },
    { text: "我不太会说情话，但我打算用一辈子来说。", by: "我" },
    { text: "你笑的时候，我这里就晴了。", by: "我" },
    { text: "除了你，我谁都不想要，也谁都比不上。", by: "我" },
    { text: "你看星星，我看你，星星没你好看。", by: "我" },
    { text: "从今天起，我的每一个明天都想有你。", by: "我" },
    { text: "如果时间可以停，我想停在你抱我的那一刻。", by: "我" },
    { text: "和你在一起之后，普通的一天也变得值得纪念。", by: "我" },
    { text: "我数过了，喜欢你的理由有很多，但最主要的那个是你。", by: "我" },
    { text: "想陪你把日子过成诗，虽然我只会写很笨的句子。", by: "我" },
    { text: "你在的地方，就是我最想回的家。", by: "我" },
    { text: "风很轻，云很软，你很好，我都很喜欢。", by: "我" },
    { text: "我把喜欢藏了很久，后来发现藏不住。", by: "我" },
    { text: "你不用变得更好，你现在的样子我就已经很心动了。", by: "我" },
    { text: "希望很多年以后，你还是会笑着叫我名字。", by: "我" },
    { text: "今天的月亮很圆，但还是没你圆——我是说你笑起来的样子。", by: "我" },
    { text: "喜欢你这件事，我从来没打算停。", by: "我" },
    { text: "你是我所有计划里，唯一不想改的那一项。", by: "我" },
    { text: "山高水远，我只想和你走完剩下的路。", by: "我" }
  ],

  // ── 恋爱签（每天抽一签）──
  lucks: [
    { level: "大吉", text: "今天适合抱一下，也适合被抱一下。" },
    { level: "大吉", text: "你说的话，他都会认真听。" },
    { level: "中吉", text: "今天会有人偷偷想你，不止一次。" },
    { level: "中吉", text: "适合吃甜的，也适合被甜到。" },
    { level: "小吉", text: "慢一点也没关系，他一直在。" },
    { level: "小吉", text: "今天的小情绪，会被一句晚安治好。" },
    { level: "大吉", text: "想见的人，很快就能见到。" },
    { level: "中吉", text: "今天的你，比昨天更好看一点。" },
    { level: "小吉", text: "适合听歌，适合散步，适合什么都不做。" },
    { level: "大吉", text: "今天所有的不顺，都会被他兜住。" },
    { level: "中吉", text: "有一件小事，会让你突然笑出来。" },
    { level: "小吉", text: "累了就靠一下，不用逞强。" }
  ],

  // ── 命运转盘选项 ──
  wheelOptions: [
    { text: "吃火锅" },
    { text: "吃烤肉" },
    { text: "吃日料" },
    { text: "吃面" },
    { text: "点外卖" },
    { text: "我来做" },
    { text: "看电影" },
    { text: "去散步" },
    { text: "早点睡" }
  ],

  // ── 互动问答 ──
  quiz: {
    title: "关于我们的小问答",
    subtitle: "答对全部，有惊喜等着你",
    questions: [
      { q: "我们第一次约会去了哪里？", options: ["电影院", "那家小咖啡馆", "公园", "商场"], answer: 1, hint: "你点了一杯热拿铁" },
      { q: "我最常叫你什么？", options: ["宝宝", "小檀宝宝", "傻瓜", "名字"], answer: 1, hint: "宇宙的中心" },
      { q: "你最喜欢的花是什么？", options: ["玫瑰", "向日葵", "樱花", "百合"], answer: 0, hint: "红的颜色" },
      { q: "我们一起看的第一部电影？", options: ["你的名字", "星际穿越", "怦然心动", "花束般的恋爱"], answer: 2, hint: "响起《Thousand Years》的那部" },
      { q: "我们的纪念日是哪天？", options: ["5月06日", "6月1日", "7月14日", "1月1日"], answer: 0, hint: "故事开始的那天" }
    ],
    allCorrect: "所有人都猜不到，我有多喜欢你。",
    wrongHint: "再想想，答案藏在我们的回忆里～"
  },

  // ── 时间胶囊（写给未来的信，到日期才能拆开）──
  // { title, from, text, openDate, emoji }
  capsules: [],

  // ── 成就 / 里程碑（解锁式徽章）──
  // { title, desc, icon, date }  date 空=未解锁
  achievements: [],

  // ── 双人实时留言板（走云同步的小纸条）──
  // { from, text, date }
  notes: [],

  // 终章情话
  finalMessage: "宇宙再大，也不过是你回眸时，我眼里的光。",
  footer: "Made with ❤️ & 一点点宇宙的尘埃"
};
