import type { CharacterProfile, QualityValue, SizeOption } from '../types/studio';

export const UNIFIED_STYLE_PREFIX_ZH =
  '现代都市悬疑青春小说插画风格，细腻半写实二次元厚涂，电影级冷峻光影，胶片颗粒质感，自然真实的东亚中学生长相与现代中国校园写实细节，高精细度，构图干净克制。';

export const UNIFIED_STYLE_PREFIX_EN =
  'Modern urban mystery youth novel illustration style, semi-realistic anime painterly rendering, cinematic restrained lighting, subtle film grain, authentic Chinese middle and high school aesthetic, high detail, atmospheric depth.';

export const SIZE_OPTIONS: SizeOption[] = [
  {
    value: 'auto',
    label: '自动',
    ratioLabel: 'auto',
    aspectClass: 'aspect-[3/4]',
    usage: '由模型按提示词自动决定比例',
  },
  {
    value: '1024x1536',
    label: '2:3 竖图',
    ratioLabel: '1024×1536',
    aspectClass: 'aspect-[2/3]',
    usage: '角色立绘与人设卡（推荐）',
  },
  {
    value: '1024x1365',
    label: '3:4 封面',
    ratioLabel: '1024×1365',
    aspectClass: 'aspect-[3/4]',
    usage: '小说封面与社媒展示',
  },
  {
    value: '1024x1024',
    label: '1:1 头像',
    ratioLabel: '1024×1024',
    aspectClass: 'aspect-square',
    usage: '角色特写头像与方形图鉴',
  },
  {
    value: '1920x1080',
    label: '16:9 剧照',
    ratioLabel: '1920×1080',
    aspectClass: 'aspect-video',
    usage: '电影剧照感与环境氛围场景',
  },
  {
    value: '1080x1920',
    label: '9:16 竖屏',
    ratioLabel: '1080×1920',
    aspectClass: 'aspect-[9/16]',
    usage: '全屏手机壁纸与竖版海报',
  },
];

export const QUALITY_OPTIONS: Array<{ value: QualityValue; label: string }> = [
  { value: 'auto', label: '自动' },
  { value: 'standard', label: '标准' },
  { value: 'high', label: '高清' },
];

export const FREEFORM_CHARACTER_ID = 'custom-freeform';

export const INITIAL_CHARACTERS: CharacterProfile[] = [
  {
    id: 'lu-beichen',
    index: '01',
    name: '陆北辰',
    ageLabel: '15岁 · 男',
    identity: '初三 / 高一学生',
    roleInTeam: '逻辑推理与观察核心',
    catchphrase: '“不对。”',
    summary: '成绩中等但逻辑推理能力极强，沉默寡言并非刻意高冷，而是真的不善言辞，开口必中要害。',
    traits: '超强记忆力，能在混乱现场迅速捕捉关键矛盾与细节。',
    weakness: '社交能力较弱，不擅长说服或安抚他人，面对交际场合容易卡壳。',
    detailNote: '父母离异，由退休刑警爷爷抚养长大，自幼耳濡目染观察与侦查基本功。',
    defaultSize: '1024x1536',
    promptZh:
      '15岁中国少年，初三至高一学生，身形偏瘦清俊，利落微乱的黑色短发，眼神清冷锐利且高度专注，微微蹙眉露出发现破绽时的审视神情，神态安静克制、带着不善言辞的微弱疏离感，并非刻意耍帅。身穿略微宽松的中国现代深蓝灰校服外套内搭白色T恤，手中握着一本翻旧的黑色皮面小笔记本和一支普通中性笔。半身肖像构图，背景是黄昏细雨后的老旧居民楼巷口与模糊的都市街灯，冷青色与微弱暖路灯交错的电影感侧逆光，悬疑推理氛围。',
    promptEn:
      'A 15-year-old Chinese teenage boy, lean build, slightly messy short black hair, sharp observant dark eyes with intense focus, subtle furrowed brow as if noticing a contradiction, quiet and socially awkward demeanor without trying to look cool. Wearing a slightly loose modern Chinese navy-and-gray school uniform jacket over a plain white tee, holding a worn black pocket notebook and a simple ballpoint pen. Medium portrait shot, standing in a damp old residential alley at dusk with blurred city streetlights behind him, cool teal shadows and faint warm rim lighting, urban mystery atmosphere.',
  },
  {
    id: 'su-tang',
    index: '02',
    name: '苏棠',
    ageLabel: '15岁 · 女',
    identity: '同校信息技术课代表',
    roleInTeam: '数据追踪与技术突破',
    summary: '技术能力远超同龄人的实用派黑客，话极少且直来直去，面无表情只是懒得表演情绪。',
    traits: '擅长从电子设备与网络中提取线索、编写脚本与追踪数据流，与陆北辰形成互补搭档。',
    weakness: '过度依赖数据证据，容易忽略人的主观动机，也不擅长处理缺乏数据支撑的直觉。',
    detailNote: '技术边界写实：能入侵中等系统但非万能，每次操作都有耗时、暴露与物理接触成本。',
    defaultSize: '1024x1536',
    promptZh:
      '15岁中国少女，利落干练的黑色齐耳短发，几缕碎发垂在额前，五官清秀但完全面无表情，眼神平淡直率、透着懒得应付情绪的冷静理智，没有夸张冷笑。身穿宽松深炭灰色连帽卫衣外搭学校校服外套，脖颈挂着一副旧头戴式耳机，双手自然搭在一台贴满纯色哑光贴纸的黑色轻薄笔记本电脑键盘上，手边散落着数据线与银色U盘。半身场景构图，身处夜晚昏暗安静的学校信息机房或书桌前，电脑屏幕泛出微弱的冷蓝色荧光与流动代码倒影照亮她的半边脸庞，高对比度暗调光影。',
    promptEn:
      'A 15-year-old Chinese teenage girl, neat short black bob hair with light bangs, completely deadpan neutral expression, calm and direct eyes showing quiet detachment rather than hostility. Wearing an oversized dark charcoal hoodie layered under a modern Chinese school uniform jacket, worn headphones around her neck, fingers resting on the keyboard of a sleek matte-black laptop surrounded by tangled cables and a plain USB drive. Medium shot in a dimly lit school computer lab at night, faint cool cyan glow from the laptop screen illuminating her face with reflections of terminal lines, restrained dark cinematic lighting.',
  },
  {
    id: 'zhao-ye',
    index: '03',
    name: '赵野',
    ageLabel: '16岁 · 男',
    identity: '高一体育特长生 · 篮球队替补',
    roleInTeam: '行动执行与团队润滑剂',
    summary: '胆大、体能好、执行力极强，嘴比脑子快却心地善良、极讲义气，是让整支队伍能聊到一块去的关键纽带。',
    traits: '行动果断不磨叽，负责跑腿、探路、壮胆，关键时刻绝对靠得住。',
    weakness: '容易冲动，不擅长细致分析，有时行动太快反而打乱节奏。',
    detailNote: '最喜欢逗黑猫“黑糖”，尽管黑糖从未给过他好脸色。',
    defaultSize: '1024x1536',
    promptZh:
      '16岁中国高一男生，身材高大结实、充满少年运动感，健康的小麦色皮肤，利落的黑棕色短发，眉眼开朗直率，正露出爽朗大咧的笑容、眼神透着讲义气与一股冲劲。身穿敞开的中国中学运动风校服外套，内搭印有号码的校队篮球训练背心，单手随意夹着一颗磨损的橙色篮球，肩上挎着运动帆布包。半身动态构图，背景是傍晚夕阳余晖下的学校室外篮球场与铁丝网，温暖的橘金色逆光勾勒发丝与肩线，空气中漂浮微尘，青春热血且接地气的写实质感。',
    promptEn:
      'A 16-year-old Chinese high school boy, tall and athletic build, sun-kissed tan skin, short energetic dark hair, bright impulsive expression with a wide genuine grin, warm and dependable vibe. Wearing an unzipped Chinese sporty school tracksuit jacket over a numbered school basketball practice jersey, casually holding a scuffed basketball under one arm with a gym bag slung over his shoulder. Dynamic medium shot on an outdoor school basketball court at late afternoon golden hour, chain-link fence and fading sunset sky in the background, warm golden rim light highlighting his hair and shoulders.',
  },
  {
    id: 'shen-zhiyao',
    index: '04',
    name: '沈知遥',
    ageLabel: '14岁 · 女',
    identity: '初二学生',
    roleInTeam: '背景调查与移动百科',
    summary: '全校年级最小但知识储备最庞大的人，安静淡然不是害羞，一旦触及专业与资料领域会变得格外健谈。',
    traits: '长期囤积失踪人口档案、旧报纸、城市规划图、民间传说与法律条文，擅长填补团队认知盲点。',
    weakness: '体力较差、跑不动，面对需要身体对抗或长距离奔袭的场景基本无能为力。',
    detailNote: '并非神童，而是源于惊人的阅读量与常年分类归档习惯。',
    defaultSize: '1024x1536',
    promptZh:
      '14岁中国初二少女，身形娇小纤细、带着一丝文弱的书卷气，黑长直发松松束成低马尾或垂落肩头，皮肤白皙，眼神沉静清澈且带着超出年龄的笃定与专注，表情安静淡然，不是胆怯害羞而是波澜不惊。身穿整洁合身的蓝白色中国初中校服，双臂怀抱着厚厚一叠旧牛皮纸档案袋、泛黄的旧报纸剪报、折叠起来的陈旧城市规划图纸，纸页边角贴满彩色分类便签条。半身构图，背景是老旧的木质书架与堆满旧书资料的昏暗阅览室，一束斜射的窗光或台灯暖光落在她身上与纸页间，静谧而神秘的知识氛围。',
    promptEn:
      'A 14-year-old Chinese junior high school girl, petite and delicate build, neat straight black hair in a loose low ponytail, pale skin, calm composed eyes radiating quiet intelligence and focus rather than shyness, serene unbothered expression. Wearing a tidy modern Chinese blue-and-white middle school uniform, hugging a thick stack of worn manila archive folders, yellowed vintage newspaper clippings, and folded old city planning maps marked with neat sticky tabs. Medium portrait in a dimly lit archive room or old library filled with stacked books and clippings, soft slanted window light illuminating floating dust and paper textures.',
  },
  {
    id: 'hei-tang',
    index: '05',
    name: '黑糖',
    ageLabel: '黑猫 · 来路不明',
    identity: '废弃地铁站常客',
    roleInTeam: '方向与信任锚点',
    summary: '三个月前出现在废弃地铁站的纯黑短毛猫，不亲近人却总在关键时刻现身，保持纯粹真实的猫科习性。',
    traits: '通体黑毛与明亮琥珀色眼睛，颈间挂着磨损旧皮袋，内藏一枚空白且无法格式化的无标识U盘。',
    weakness: '绝不拟人化、无超自然魔力，它的出现与引领始终留白而不被解释。',
    detailNote: '队员们不需要理解它的来历，只需要知道：黑糖出现时，方向是对的。',
    defaultSize: '1920x1080',
    promptZh:
      '一只完全真实自然、绝不拟人化的纯黑色短毛猫，体型匀称精干，全身油亮深邃的漆黑毛发，唯有一双极其锐利通透的琥珀色竖瞳正静静凝视前方。它的脖子上系着一条斑驳磨损的深棕色旧皮质项圈与小皮袋，皮袋略显陈旧微鼓，袋口隐约露出一小截没有任何标识的暗银色金属旧U盘一角。它保持真实的猫科姿态，安静蹲坐在幽暗潮湿的废弃地铁站水泥站台边缘，远处是漆黑深邃的铁轨隧道与一盏闪烁着微弱冷白光的破旧指示灯，空气中弥漫淡淡水汽与尘埃。低调克制的冷色调光影，神秘、警觉、疏离而沉静的悬疑质感，精细毛发纹理。',
    promptEn:
      'A completely realistic, non-anthropomorphic sleek black shorthair cat, lean and agile, glossy pitch-black fur, piercing luminous amber eyes with vertical pupils gazing calmly ahead. Around its neck hangs a weathered worn dark brown leather pouch on an old leather cord, the slightly open flap subtly revealing the corner of an unmarked matte silver USB flash drive tucked inside. Natural feline posture, sitting alertly on the cracked concrete edge of a dimly lit abandoned subway platform, dark train tunnel stretching into shadows behind it with a single faint flickering cool fluorescent light, damp concrete reflections and mist. Cinematic low-key lighting, mysterious, aloof, grounded urban suspense atmosphere.',
  },
];
