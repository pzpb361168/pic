import type { ComicChapter, ComicPanel } from '../types/studio';

export const CHAPTER_ONE_ID = 'chapter-01-invitation';
export const CHAPTER_ONE_TITLE = '第一章 邀请函';
export const CHAPTER_ONE_SUBTITLE = '都市悬疑条漫改编 · 全 10 镜分镜脚本';
export const CHAPTER_ONE_MD_PATH = '/assets/aistudio/novels____________________fc728c95.md';

export const COMIC_STYLE_PREFIX_ZH =
  '现代中国都市悬疑彩色条漫风格，精致半写实国漫赛璐璐与电影厚涂结合，干净利落的线条，冷峻克制的电影打光，高对比度阴影，无画面内文字与气泡，保持人物相貌与校服设定前后一致，高清漫画分镜质感。';

export const COMIC_STYLE_PREFIX_EN =
  'Modern Chinese urban mystery full-color webtoon manhua panel, refined semi-realistic anime ink lines with cinematic cel-shaded painterly lighting, moody shadows, consistent Chinese teenage character designs and school uniforms, NO text or speech bubbles inside the artwork, high-detail comic frame.';

export const CHAPTER_ONE_PANELS: ComicPanel[] = [
  {
    id: 'ch1-p01',
    index: '01',
    title: '凌晨 02:17 的纯黑图标',
    shotType: '暗光特写 · 俯拍视角',
    characters: ['陆北辰'],
    narration: '凌晨两点十七分。手机屏幕无声亮起，桌面最后一屏多出一个没有名字的纯黑图标——中间只有一个白色的“？”。',
    dialogues: [
      { speaker: '系统界面', text: '你好，陆北辰。你被邀请了。开始？', position: 'right' },
      { speaker: '陆北辰', text: '有病。', position: 'left' },
    ],
    size: '1024x1365',
    promptZh:
      '深夜漆黑的中国普通居民楼少年卧室，凌晨两点十七分。15岁偏瘦清俊的中国少年陆北辰（微乱黑色短发、眼神清冷锐利、穿简单白色睡衣T恤）坐在床边低头盯着发光的智能手机，手机屏幕的冷白光照亮他微蹙的眉眼。前景特写他手中的黑色手机屏幕，极简纯黑界面中央有一个锐利醒目的白色问号图标，周围卧室陷入深蓝漆黑阴影，悬疑惊悚开篇氛围。',
    promptEn:
      'Pitch-dark ordinary Chinese teenage bedroom at 2:17 AM. 15-year-old lean Chinese boy Lu Beichen (slightly messy short black hair, sharp focused eyes, wearing a plain white tee) sits on the edge of his bed looking down at a glowing smartphone, cold white screen light illuminating his slightly furrowed face. Foreground close-up showing the phone screen with a stark pure-black minimal interface featuring a crisp white question mark icon in the center, deep navy shadows, suspenseful opening comic panel.',
    status: 'idle',
  },
  {
    id: 'ch1-p02',
    index: '02',
    title: '监控里的红衣女孩',
    shotType: '画面冲击 · 监控定格',
    characters: ['林念可', '陆北辰'],
    narration: '屏幕骤然转白，浮出一张布满雪花噪点的监控截图——03:47，地铁 7 号线空无一人的站台。倒计时：47:00:00。',
    dialogues: [
      { speaker: '系统界面', text: '她叫林念可。三天前在地铁7号线末班车消失。车厢到站时是空的。找到她。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '充满诡异压迫感的俯角地铁站监控录像画面质感：凌晨空荡冰冷的中国地铁站台，荧光灯惨白闪烁，画面布满颗粒噪点与扫描线。站台中央独自站着一名17岁中国女孩林念可，穿着刺眼醒目的红色连帽卫衣，正仰起头对着摄像头方向露出古怪而令人不安的微笑，仿佛在盯着镜头后方的某样东西，她垂在身侧的手紧紧攥着一张皱巴巴的白色小纸条。红衣在灰冷死寂的站台中极具视觉冲击力。',
    promptEn:
      'Eerie high-angle CCTV surveillance footage perspective of an empty Chinese subway platform late at night, harsh flickering fluorescent lights, heavy digital grain and subtle scanlines. Standing alone in the middle of the platform is 17-year-old Chinese girl Lin Nianke wearing a striking vivid red hoodie, looking toward the camera with an unsettling strange smile as if gazing at something behind the lens, one hand tightly clenching a crumpled white paper note. Dramatic crimson hoodie contrasting against cold desolate gray concrete.',
    status: 'idle',
  },
  {
    id: 'ch1-p03',
    index: '03',
    title: '不存在任何痕迹',
    shotType: '中近景 · 侧逆光',
    characters: ['陆北辰'],
    narration: '他把照片放大到像素模糊，连搜数个关键词却一无所获。一个三天前失踪的人，在互联网上竟不存在任何痕迹——这本身就是最大的疑点。',
    dialogues: [
      { speaker: '陆北辰（内心）', text: '不对……她手里攥着纸条。而且全网没有任何寻人记录。', position: 'left' },
    ],
    size: '1024x1365',
    promptZh:
      '凌晨昏暗的书桌前，15岁瘦削中国少年陆北辰微倾身体靠近台灯与手机屏幕，右手食指捏着手机边缘放大监控截图，眉头深深锁起，眼神冷静锐利透出刑侦般的专注推敲。书桌上摊着一本旧黑色皮面小笔记本和中性笔，手机冷蓝屏幕光与窗外微弱城市夜色交错，悬疑推理紧绷感。',
    promptEn:
      'At a dim desk before dawn, 15-year-old lean Chinese boy Lu Beichen leans closely toward his smartphone screen, fingers zooming into a grainy surveillance image, brow deeply furrowed with sharp detective-like concentration. A worn black pocket notebook and ballpoint pen rest on the desk, cool blue screen glow mixing with faint distant city night light through the window, tense mystery atmosphere.',
    status: 'idle',
  },
  {
    id: 'ch1-p04',
    index: '04',
    title: '五层境外代理',
    shotType: '双人中景 · 校园早自习',
    characters: ['苏棠', '陆北辰'],
    narration: '第二天早自习，陆北辰把手机推到苏棠面前。她面无表情，但手指间的笔转得比平时更快。',
    dialogues: [
      { speaker: '苏棠', text: '查不了。流量跳了五层境外代理，没有安装包、没有签名——它像专门给你送来的一封信。', position: 'right' },
      { speaker: '陆北辰', text: '你信这个？', position: 'left' },
      { speaker: '苏棠', text: '我信数据。数据告诉我，这东西极不正常。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '清晨明亮却略显安静的中国中学教室课桌旁，窗外透进清冷晨光。15岁黑色齐耳短发少女苏棠（身穿宽松深炭灰连帽卫衣外搭深蓝灰中学运动校服外套，完全面无表情、眼神冷静理智）低头看着桌上的智能手机与一台摊开的黑色轻薄笔记本电脑里的网络追踪曲线，右手习惯性地高速转着一支中性笔；坐在旁边的15岁少年陆北辰（穿同校蓝灰校服、黑色短发）侧身专注凝视屏幕，周围虚化呈现正在早自习的同学背影。',
    promptEn:
      'Quiet morning self-study inside a modern Chinese high school classroom with cool pale morning light through windows. 15-year-old short black bob-haired girl Su Tang (oversized dark charcoal hoodie under navy-gray school tracksuit jacket, completely deadpan calm expression) studies a smartphone next to her matte-black laptop displaying network trace graphs while spinning a pen rapidly between her fingers; beside her, 15-year-old Lu Beichen in matching school uniform leans in intently, blurred classmates in background.',
    status: 'idle',
  },
  {
    id: 'ch1-p05',
    index: '05',
    title: '被官方清空的失踪档案',
    shotType: '群像中景 · 课桌交锋',
    characters: ['沈知遥', '赵野', '陆北辰', '苏棠'],
    narration: '后排探头的赵野刚脱口惊呼，一直埋头记笔记的沈知遥却头也没抬，把一本厚厚的档案本推了过来。',
    dialogues: [
      { speaker: '赵野', text: '卧槽，这是真的？地铁凭空消失？！', position: 'left' },
      { speaker: '沈知遥', text: '小声点。林念可，17岁，附中高二。她的失踪档案只剩名字和年龄——信息是被官方层面刻意清理过的。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '中国中学教室课桌间的四人互动中景：前排身形娇小文弱的14岁初二女生沈知遥（黑长直低马尾、白皙文静、戴细框眼镜、穿蓝白中学运动校服，眼神沉静笃定）轻推眼镜，将一本贴满彩色便签条的厚厚手写档案笔记本推过桌面；后排身材高大健壮的小麦色皮肤16岁体育生赵野（短发、校服外套敞开露出篮球训练背心）激动地探过身瞪大双眼；陆北辰与苏棠同时略显诧异地转向沈知遥，充满青春悬疑小队集结的戏剧张力。',
    promptEn:
      'Dynamic four-character medium shot around Chinese classroom desks: petite 14-year-old girl Shen Zhiyao (straight black hair in low ponytail, slim glasses, neat blue-and-white school uniform, calm composed eyes) adjusts her glasses while sliding a thick tabbed archive notebook across the desk; tall athletic tanned 16-year-old boy Zhao Ye (short hair, unzipped school jacket over basketball jersey) leans eagerly over from behind with wide excited eyes; Lu Beichen and Su Tang turn toward Shen Zhiyao in surprise.',
    status: 'idle',
  },
  {
    id: 'ch1-p06',
    index: '06',
    title: '46:21:14 —— 接受任务',
    shotType: '紧绷特写 · 抉择瞬间',
    characters: ['赵野', '陆北辰'],
    narration: '沉默几秒后，赵野咧嘴把手机递回来。陆北辰看着精准跳动到秒的红色倒计时，想起照片里林念可诡异的笑容。',
    dialogues: [
      { speaker: '赵野', text: '干不干？', position: 'left' },
      { speaker: '陆北辰', text: '干。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '高张力电影感双焦构图：近景中15岁少年陆北辰的手指坚定地悬停并按下课桌上黑色智能手机屏幕里的按钮，屏幕散发冰冷微光；画面后景左侧是咧嘴露出热血爽朗笑容的体育生赵野，右侧是陆北辰目光冷峻沉着、毫不动摇的半张脸，光影锐利分明，决断瞬间的漫画压迫感。',
    promptEn:
      'High-tension cinematic comic close-up composition: in the foreground, 15-year-old Lu Beichen presses his index finger firmly onto a glowing dark smartphone interface on a wooden school desk; behind it, athletic boy Zhao Ye grins eagerly on the left while Lu Beichen’s sharp resolute eyes lock onto the screen on the right, dramatic contrast lighting capturing the decisive turning point.',
    status: 'idle',
  },
  {
    id: 'ch1-p07',
    index: '07',
    title: '提示：黑糖知道路',
    shotType: '记忆闪回 · 双重曝光',
    characters: ['陆北辰', '黑糖'],
    narration: '新线索指向城南旧货市场 B 区 17 号，屏幕底部却浮出一行冰冷小字。他从没对任何人提过那只三个月前捡到的黑猫。',
    dialogues: [
      { speaker: '系统提示', text: '第一站：城南旧货市场 B区17号摊位。找卖旧磁带的老头，问他：林念可欠你的那首歌，还唱吗？', position: 'right' },
      { speaker: '系统底部小字', text: '提示：黑糖知道路。', position: 'left' },
    ],
    size: '1024x1365',
    promptZh:
      '富有电影悬疑感的漫画心理震撼分镜：前景是15岁少年陆北辰骤然皱紧眉头、瞳孔微缩的惊愕近景特写；背景以暗冷蓝色记忆闪回的视觉叠层呈现潮湿幽暗的废弃地铁站台，一只真实自然的纯黑短毛猫安静蹲坐，琥珀色眼睛锐利凝视，脖子上系着斑驳旧棕色小皮袋，袋口隐约露出一小截无标识银色金属U盘。强烈的悬疑反转张力。',
    promptEn:
      'Dramatic psychological reveal comic panel: foreground close-up of 15-year-old Lu Beichen suddenly frowning deeply with narrowed startled eyes; layered behind him in cool desaturated flashback tones is a damp abandoned subway platform where a realistic sleek black shorthair cat with piercing amber eyes sits silently, wearing a worn brown leather neck pouch slightly revealing an unmarked silver USB drive.',
    status: 'idle',
  },
  {
    id: 'ch1-p08',
    index: '08',
    title: '夕阳校门口的黑猫',
    shotType: '逆光中景 · 角色登场',
    characters: ['黑糖', '赵野', '陆北辰', '苏棠', '沈知遥'],
    narration: '放学后的校门口，四人决定避开地铁改坐公交。赵野刚嘟囔着叫黑糖，灌木丛里便钻出一道漆黑身影。',
    dialogues: [
      { speaker: '赵野', text: '黑糖呢？叫它来啊。', position: 'left' },
      { speaker: '陆北辰', text: '它让咱们跟上。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '傍晚浓郁橘金色夕阳逆光下的中国中学校门口街道旁。前景低角度特写一只完全真实、绝不拟人化的精干纯黑短毛猫，刚从路边绿色灌木丛钻出，脖子上挂着旧棕色小皮袋，迈出两步后优雅停驻回头，一双通透锐利的琥珀色竖瞳在落日余晖中闪耀冷光。中景处蹲在路边的体育生赵野一脸意外，身旁站着穿校服的陆北辰、低头查手机公交路线的短发女生苏棠、以及正手绘旧货市场平面图的娇小戴眼镜女生沈知遥。',
    promptEn:
      'Golden hour late afternoon sunset outside a Chinese middle and high school gate. Low-angle foreground focus on a realistic, non-anthropomorphic lean black shorthair cat emerging from roadside bushes with a weathered brown leather pouch around its neck, pausing mid-stride to glance back with glowing luminous amber eyes. Midground shows athletic boy Zhao Ye crouching in surprise alongside uniformed Lu Beichen, short-haired Su Tang checking bus routes on her phone, and petite bespectacled Shen Zhiyao sketching a market map.',
    status: 'idle',
  },
  {
    id: 'ch1-p09',
    index: '09',
    title: '小巷里的黑色指挥棒',
    shotType: '纵深远景 · 跟随构图',
    characters: ['黑糖', '陆北辰', '苏棠', '赵野', '沈知遥'],
    narration: '巷子极窄，斑驳墙面贴满小广告。黑糖走得飞快，尾巴竖得笔直，像一根引领方向的黑色指挥棒。',
    dialogues: [],
    size: '1024x1365',
    promptZh:
      '充满纵深电影透视感的中国老旧居民楼窄巷暮色全景：两侧灰旧水泥老墙贴满斑驳泛黄的“疏通下水道”“办证”等写实小广告，头顶交错着凌乱电线与即将沉入靛蓝暮色的晚霞窄天。前方水泥路中央，一只纯黑短毛猫尾巴笔直高竖、步伐利落地领路前行；后方十步处，身穿现代中国中学运动校服的四名少年少女（高大的赵野、沉着的陆北辰、背着双肩包戴耳机的苏棠、抱紧笔记本微微落后的娇小沈知遥）正警惕而迅速地顺着窄巷紧随其后。',
    promptEn:
      'Deep one-point perspective twilight shot down a narrow old Chinese residential alleyway. Weathered concrete walls plastered with peeling local flyers and overhead tangled power lines beneath a fading indigo dusk sky. Leading confidently down the center of the lane is a sleek black shorthair cat with its tail held straight upright like a conductor baton; trailing behind are the four uniformed teenagers—tall Zhao Ye, composed Lu Beichen, headphone-wearing Su Tang, and petite notebook-holding Shen Zhiyao moving cautiously forward.',
    status: 'idle',
  },
  {
    id: 'ch1-p10',
    index: '10',
    title: '红漆铁门：B 区 17 号',
    shotType: '悬念收尾 · 戏剧大景',
    characters: ['赵野', '陆北辰', '苏棠', '沈知遥', '黑糖'],
    narration: '三分钟后，它停在一扇锈迹斑斑的旧铁门前。门没锁，黑糖一闪身钻了进去。四人互视一眼——赵野率先推开了门。',
    dialogues: [
      { speaker: '旁白', text: '第一章 完 · 门后的磁带铺，倒计时仍在跳动。', position: 'right' },
    ],
    size: '1024x1365',
    promptZh:
      '极富悬念冲击力的漫画章节结尾大景：幽暗潮湿的窄巷尽头矗立着一扇厚重锈迹斑斑的深灰旧铁门，斑驳铁门面上用暗红色油漆粗糙刷着醒目的手写大字风格涂痕（视觉符号感强但保持自然旧化）。铁门被微微推开一道黑沉沉的门缝，一丝诡异幽暗的冷气与深不见底的室内阴影从门后漫出，一双猫科琥珀色微光在门缝深处一闪而没；门外，高大果敢的体育生赵野伸手握住生锈门沿率先推门，身旁的陆北辰眼神锐利戒备，苏棠与沈知遥紧随其后，冷蓝暮光与铁门暗红锈迹构成强烈电影悬疑张力。',
    promptEn:
      'Cliffhanger chapter-finale dramatic comic shot at the dead end of a dim damp alley: a heavy weathered rusted iron door stands slightly ajar, marked with weathered dark red paint streaks. Deep pitch-black mystery shadows spill from inside the doorway where faint amber cat eyes vanish into the dark; outside, athletic boy Zhao Ye decisively pushes the rusted door open while sharp-eyed Lu Beichen, deadpan Su Tang, and calm Shen Zhiyao brace behind him, dramatic twilight blue shadows contrasting with rusted crimson metal.',
    status: 'idle',
  },
];

export const BUILTIN_CHAPTER_ONE: ComicChapter = {
  id: CHAPTER_ONE_ID,
  title: CHAPTER_ONE_TITLE,
  subtitle: CHAPTER_ONE_SUBTITLE,
  sourceFilePath: CHAPTER_ONE_MD_PATH,
  panels: CHAPTER_ONE_PANELS,
  createdAt: 1,
  isBuiltin: true,
};

