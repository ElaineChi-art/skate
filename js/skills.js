// 滑伴 · 課程內容
// 教學口令全部出自 research/research.md 讀過的來源（每招的 src 列出代號）。
// 標「（本文分析）」的是我們依來源整理/換算的建議，不是來源原文。
// 鏡頭檢查的數字門檻：所有來源都「沒有」給角度數字 → 這裡的門檻是本 App 自訂的寬鬆判斷（本文分析），用來抓「明顯沒做到」，不是教練標準。
import { isGoofy } from './app.js';

export const SOURCES = {
  SGB: { name: 'Skateboard GB《Getting Started Skateboarding》入門單張（英國滑板總會）', url: 'https://skateboardgb.org/wp-content/uploads/2024/02/learntoskatev5.pdf' },
  SLAG: { name: 'Skate Like a Girl 教練手冊 Toolkit 第 2 版（2021）', url: 'https://www.skatelikeagirl.com/uploads/3/1/1/5/31151579/skate_like_a_girl_toolkit_external_2021.pdf' },
  SKS: { name: 'Charl Jensel《Skate Instruction Manual》（Skateistan South Africa）', url: 'https://cdn.prod.website-files.com/681af1f9d56fda58a0de0631/69f09f6f48f38a4999f29915_Skate%20Instruction%20Manual%20(beginner%20to%20advanced).pdf' },
  USSEA: { name: 'Nike〈How To Start Skateboarding As an Adult〉引述 USSEA 創辦人 Joe Eberling（2022）', url: 'https://www.nike.com/a/how-to-skateboard' },
  AAOS: { name: '美國骨科醫學會 AAOS OrthoInfo〈Skateboarding Safety〉', url: 'https://www.orthoinfo.org/en/staying-healthy/skateboarding-safety' },
  AAP: { name: '美國兒科醫學會 AAP HealthyChildren〈Skateboard Safety〉（2024）', url: 'https://www.healthychildren.org/English/safety-prevention/at-play/Pages/Skateboard-Safety.aspx' },
  KH: { name: 'KidsHealth (Nemours)〈Skateboarding Safety〉', url: 'https://kidshealth.org/en/teens/safety-skateboarding.html' },
  GEORGE: { name: 'George K 等（2024）成人滑板骨折 NEISS 分析，Am J Emerg Med 86:98–103', url: 'https://pubmed.ncbi.nlm.nih.gov/39396409/' },
  FRED: { name: 'Frederick EC 等（2006）Ollie 地面反作用力，J Appl Biomech 22(1):33–40', url: 'https://pubmed.ncbi.nlm.nih.gov/16760565/' },
  WALSH: { name: 'Walsh M 等（2006）初學者與熟手 ollie 力–時間曲線，ISBS', url: 'https://ojs.ub.uni-konstanz.de/cpa/article/view/265/224' },
  WOOD: { name: 'Wood LB 等（2020）Ollie 運動學，Apunts 36(141):87–91', url: 'https://www.redalyc.org/journal/5516/551663679010/551663679010.pdf' },
  MP: { name: 'Google MediaPipe Pose Landmarker 文件與模型卡', url: 'https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker' },
  TRAFFIC: { name: '道路交通管理處罰條例 第 78 條（全國法規資料庫）', url: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0040012' },
  TPEPARK: { name: '臺北市公園管理自治條例 第 11、15 條', url: 'https://laws.gov.taipei/law/LawSearch/LawArticleContent/FL004002' },
};

export const SAFETY = {
  short: '安全帽、護腕、護膝、護肘全部戴好（AAOS）。成人滑板骨折最常見的是手腕（20.2%），其次是腳踝（George 2024）——護腕一定要戴。',
  gear: ['安全帽（極限運動用、合頭；壞了或滿 5 年就換）', '護腕', '護膝', '護肘', '包頭、止滑的鞋子', '場地平坦、乾燥、白天、沒有車'],
  notes: [
    '美國兒科醫學會：三分之一的滑板傷害發生在剛開始學的第一週（AAP）。所以前幾課都在草地或地毯上練，板子不會滾（SGB、USSEA）。',
    '不要在擁擠步道、天黑、濕地或自製斜坡上滑（AAOS）。',
    '法規：道路交通管理處罰條例沒有寫到「滑板」，但在交通頻繁的道路嬉遊足以阻礙交通，可依第 78 條第 1 項第 4 款罰 500 元；臺北市公園未在指定場所從事「滑板車…或其他足生安全之虞之活動」可罰 2,000–10,000 元（第 11、15 條，條文寫的是滑板車）。建議到滑板場或公園指定場所練（本文分析）。',
    '成人建議先用比較穩的板子：32–36 吋 cruiser 或長板、60–70 mm 輪子（USSEA）。',
    '本 App 的動作偵測是輔助工具，不能取代護具、真人教練或醫療建議。',
  ],
};

export const STANCE_QUIZ = {
  intro: '教練的方法：兩邊都試一次，總有一邊比較自然（USSEA）。在草地上把板子放好，先用「左腳在前、右腳推地」做幾次推板動作，再換「右腳在前、左腳推地」。',
  qs: [{ q: '哪一邊推起來比較自然、比較穩？', L: '左腳在前', R: '右腳在前', goofyIf: 'R' }],
  outro: '選定後就固定下來——有人推板用一邊、學招式又換另一邊，之後要回頭重練（SLAG）。之後在「我的」隨時可以改。',
};

// 手機擺放位置（本文分析：MediaPipe 的深度估計不準，膝蓋往鏡頭方向彎時角度會被低估；放在側面看膝蓋最準——
// 我們用 3D 教練渲染的測試影片實測：正面量到膝屈 15–18°、側面 30–36°，實際約 40°）
export const CAM_PLACE = {
  nose: { name: '板頭前方', text: '手機立在<b>板頭正前方</b>約 2.5–3 公尺（你前腳那一側），站上板子後你的臉自然會朝向手機。' },
  front: { name: '你的正面', text: '手機立在<b>你正前方</b>（腳尖那一側）約 2.5–3 公尺，整塊板子橫在畫面裡。' },
};

// 鏡頭檢查用的小工具
const deg = (v) => `${Math.round(v)}°`;
const leadYaw = (m) => (isGoofy() ? -m.headYaw : m.headYaw);   // 頭往板頭方向轉幾度（正 = 對）
const C = {
  kneeBend: (min = 15) => ({ id: 'knee', label: '膝蓋彎曲', value: (m) => Math.min(m.kneeFlexL, m.kneeFlexR), fmt: deg, ok: (v) => v >= min, cue: '兩個膝蓋都要彎', say: '膝蓋彎一點，像坐椅子', joints: ['kneeL', 'kneeR'], prio: 2 }),
  kneesOut: () => ({ id: 'kout', label: '膝蓋往外', value: (m) => m.kneeGap, fmt: (v) => v.toFixed(2), ok: (v) => v >= 0.9, cue: '膝蓋往外，不要往內夾', say: '膝蓋往外打開，不要往內夾', joints: ['kneeL', 'kneeR'], prio: 3 }),
  look: (min = 25) => ({ id: 'look', label: '看前進方向', value: leadYaw, fmt: deg, ok: (v) => v >= min, cue: '頭轉向板頭，看你要去的方向', say: '眼睛看你要去的方向', joints: ['nose'], prio: 4 }),
  lookCam: (max = 45) => ({ id: 'look', label: '看前進方向', value: (m) => m.faceCam, fmt: deg, ok: (v) => v <= max, cue: '頭轉向板頭，看你要去的方向', say: '眼睛看你要去的方向', joints: ['nose'], prio: 4 }),
  noLookDown: () => ({ id: 'down', label: '不低頭', value: (m) => m.headPitch, fmt: deg, ok: (v) => v >= -40, cue: '不要低頭看腳', say: '頭抬起來，不要看腳', joints: ['nose'], prio: 3 }),
  torso: (max = 35) => ({ id: 'torso', label: '上身挺直', value: (m) => m.torsoLean, fmt: deg, ok: (v) => v <= max, cue: '用膝蓋蹲，不要彎腰', say: '背打直，用膝蓋蹲，不要彎腰', joints: ['shL', 'shR', 'hipL', 'hipR'], prio: 3 }),
  centered: () => ({ id: 'center', label: '重心在中間', value: (m) => m.center, fmt: (v) => `${Math.round(v * 100)}%`, ok: (v) => v > 0.3 && v < 0.7, cue: '重心放在兩腳中間', say: '重心回到兩腳中間', joints: ['hipL', 'hipR'], prio: 2 }),
  headOverBoard: () => ({ id: 'headc', label: '頭在板子上方', value: (m) => m.headCenter, fmt: (v) => `${Math.round(v * 100)}%`, ok: (v) => v > 0.25 && v < 0.75, cue: '頭保持在板子中間上方', say: '頭保持在板子中間', joints: ['nose'], prio: 2 }),
};

export const SKILLS = [
  {
    id: 'stance', icon: '🧍', name: '站上板子・找平衡', level: '第 1 課', stage: '第一階段：原地（草地／地毯）', motion: 'stance', view: 'front',
    desc: '在草地或地毯上站上板子，雙腳踩在螺絲上方，練蹲下站起。',
    prep: '場地：草地或地毯，板子不會滾（SGB）。護具全部戴上。',
    steps: [
      { t: '把板子放在草地或地毯上。', at: 0, short: '板子放在草地／地毯上' },
      { t: '<b>雙腳都踩在前、後輪架的螺絲上方</b>——「Bolts for Balance」。', why: 'SGB 的站板口訣；站距就由板子決定。', at: 0, short: '雙腳踩在螺絲上方' },
      { t: '兩腳側向、互相平行；膝蓋往下彎，<b>像坐椅子一樣</b>，用手臂幫忙平衡。', why: 'SLAG 巡航姿勢；USSEA 也是兩腳側向平行。', at: 1.4, short: '膝蓋彎、像坐椅子、手臂平衡' },
      { t: '<b>膝蓋往外彎，不要往內夾。</b>', why: 'SLAG 手冊寫的提醒。', at: 1.4 },
      { t: '從站姿蹲到屈膝深蹲，再站起來，重複幾次。', why: 'SGB 的練習。', at: 2.8, short: '蹲下 → 站起，重複' },
      { t: '頭轉向板頭方向，看你之後要前進的地方。', why: '「頭往哪裡，身體就往哪裡」（SLAG）。', at: 0 },
    ],
    mistakes: [
      { bad: '腳踩在板頭或板尾最邊邊', fix: '雙腳在兩組螺絲上方（SGB）' },
      { bad: '膝蓋打直、整個人僵住', fix: '膝蓋彎、放鬆，像坐椅子（SLAG）' },
      { bad: '膝蓋往內夾', fix: '膝蓋往外彎（SLAG）' },
      { bad: '低頭盯著腳', fix: '看你要去的方向（SLAG、SKS）' },
    ],
    safety: ['先在草地或地毯上，板子不會滾（SGB、USSEA）。'],
    goals: ['雙腳都能踩在螺絲上方站穩 10 秒', '蹲下站起 5 次都沒有下板', '鏡頭教練的「站姿」完成 3 次'],
    camIntro: '站上板子，膝蓋彎，看板頭方向，保持五秒',
    cam: 'nose',
    checks: () => [C.kneeBend(15), C.lookCam(45), C.torso(35)],
    drill: { type: 'hold', sec: 5, label: '次站穩' },
    src: ['SGB', 'SLAG', 'USSEA', 'SKS'],
  },
  {
    id: 'fall', icon: '🤸', name: '安全跌倒・下板', level: '第 2 課', stage: '第一階段：原地（草地／地毯）', motion: 'runout', view: 'front',
    desc: '先學會怎麼摔：蹲低、用肉多的地方著地、滾開，不要用手撐。',
    prep: '一定要在草地或軟墊上練（KH、SLAG）。美國兒科醫學會：三分之一的滑板傷害發生在剛學的第一週（AAP）。',
    steps: [
      { t: '快失去平衡時，<b>先蹲低</b>——摔的距離比較短。', why: 'AAOS、KH。', at: 0.5, short: '先蹲低' },
      { t: '<b>Run-out 跑下板</b>：後腳往前、稍微往側邊踏出去，順著板子方向跑到停。', why: 'SKS。', at: 0.9, short: '往前跑下板' },
      { t: '真的要摔：膝蓋彎著、看行進方向，盡量蹲低。', why: 'SLAG Tuck & Roll 第 1–2 步。', at: 0.5 },
      { t: '往前導那一側的肩膀滾，<b>手肘夾緊</b>，順著肩膀滾過背，手腳收起來。', why: 'SLAG 第 3–4 步；SKS：放低前導肩、縮成一團。' },
      { t: '<b>不要用手去撐地</b>，用肉多的地方著地。放鬆，像煮軟的麵條（Noodle Theory）。', why: 'AAOS、KH、SLAG。成人滑板骨折最常見的是手腕 20.2%（George 2024）。' },
      { t: '滾過背後，用前腳撐起來，從跪姿站起。', why: 'SLAG 第 5 步。' },
    ],
    mistakes: [
      { bad: '伸手去撐地', fix: '手肘夾緊、往肩膀滾（SLAG、AAOS、KH）' },
      { bad: '全身僵硬', fix: '放鬆，Relax and roll（AAOS）' },
      { bad: '站得高高的直接倒', fix: '先蹲低再摔（AAOS、KH）' },
    ],
    safety: ['先在草地或軟的地面上練（KH、SLAG）。', '護腕一定要戴：成人滑板骨折手腕最常見（George 2024）。'],
    goals: ['在草地上練 run-out 跑下板 5 次', '在軟墊上練 tuck & roll 3 次', '知道要先蹲低、不要用手撐'],
    src: ['AAOS', 'KH', 'SLAG', 'SKS', 'AAP', 'GEORGE'],
  },
  {
    id: 'push', icon: '🦶', name: '推板', level: '第 3 課', stage: '第二階段：開始滑', motion: 'push', view: 'front', ride: true,
    desc: '前腳蓋住前螺絲，後腳在地上推，推完回到側身站姿。',
    prep: '先在草地或橡膠地練推、滑、停，會了才換到水泥或柏油地（USSEA）。',
    steps: [
      { t: '前腳<b>蓋住前面兩顆螺絲</b>，約 45°；另一腳踩在板子旁邊的地上。', why: 'SGB；USSEA 說「蓋住兩顆、露出兩顆」是 sweet spot。<b>不要</b>踩在板頭（SLAG）。', at: 0, short: '前腳蓋住前螺絲，約 45°' },
      { t: '板上那隻腳的<b>膝蓋彎下</b>。', why: 'SGB、SKS。', at: 0.45, short: '前膝彎' },
      { t: '用後腳推地，把板子往前送；<b>重心留在板上那隻腳</b>——「Heart over your Knee」心在膝蓋上。', why: 'SLAG；SKS：推完把重心留在板上。', at: 0.7, short: '後腳推地・心在膝蓋上' },
      { t: '先小步推，再大步推。Control is the goal。', why: 'SLAG。', at: 1.0 },
      { t: '滑起來後轉成側身，推的那隻腳放回<b>板尾螺絲上方</b>。', why: 'SGB。', at: 1.75, short: '後腳放回板尾螺絲' },
      { t: '用前腳掌把前腳轉過來，讓身體跟雙腳對齊（兩腳側向平行）。', why: 'SGB、USSEA。', at: 2.2, short: '前腳轉回側向' },
    ],
    mistakes: [
      { bad: '前腳踩在板頭（nose）', fix: '蓋住前螺絲就好——踩板頭會往前摔（SLAG）' },
      { bad: '重心跑到地上那隻腳', fix: '心在膝蓋上：重心在板上那隻腳（SLAG）' },
      { bad: '推板用一邊、玩招又換一邊', fix: '選定前腳就固定（SLAG）' },
      { bad: '膝蓋打直推', fix: '兩膝都要彎，身體在板子正上方（SLAG）' },
    ],
    safety: ['推板生物力學沒有找到研究數據，App 只做提醒，不打分（本文分析）。', '練習地點避開交通頻繁的道路。'],
    goals: ['在草地／橡膠地推 3 下不下板', '推完能把後腳放回板尾螺絲', '陪滑模式推板 20 下'],
    src: ['SGB', 'SLAG', 'SKS', 'USSEA'],
  },
  {
    id: 'brake', icon: '🛑', name: '停下來（腳煞）', level: '第 4 課', stage: '第二階段：開始滑', motion: 'brake', view: 'front', ride: true,
    desc: '後腳放到地上，用腳跟慢慢加壓拖地停下。',
    steps: [
      { t: '準備停：前腳轉向板頭，上半身轉向前進方向。', why: 'SKS。', at: 0, short: '前腳轉向板頭' },
      { t: '後腳<b>輕輕</b>放到地上。', why: 'SKS、SGB。', at: 0.6, short: '後腳輕放地上' },
      { t: '用腳跟<b>慢慢加壓</b>拖地，直到停下。', why: 'SGB：慢慢加壓；SKS：用腳跟；USSEA：後腳轉回朝前在地上拖。', at: 1.1, short: '腳跟慢慢加壓拖地' },
      { t: '還沒準備好？先用「減速推」：腳一下一下點地慢慢減速。', why: 'SLAG 給初學者的漸進。' },
      { t: '緊急時：雙腳同時跳下板（避免劈腿），或 run-out 往前跑下板。', why: 'SLAG、SKS。' },
    ],
    mistakes: [
      { bad: '一腳用力踩死', fix: '慢慢加壓（SGB）' },
      { bad: '只跳下一隻腳，結果劈腿', fix: '雙腳同時跳下（SLAG）' },
    ],
    safety: ['先在草地或橡膠地練推、滑、停（USSEA）。', '學會停再挑戰更難的動作（KH）。'],
    goals: ['用腳煞停下 5 次', '會用減速推慢下來', '陪滑模式完成「推 3 下 → 停」任務'],
    src: ['SGB', 'SKS', 'USSEA', 'SLAG', 'KH'],
  },
  {
    id: 'carve', icon: '↪️', name: '壓板轉彎', level: '第 5 課', stage: '第二階段：開始滑', motion: 'carve', view: 'top', ride: true,
    desc: '壓腳趾、壓腳跟讓板子轉彎，眼睛看要去的方向。',
    steps: [
      { t: '先<b>原地</b>練：站在板上，輪流壓腳趾、壓腳跟。', why: 'SLAG：熟了再邊滑邊練。', at: 0, short: '原地壓腳趾／腳跟' },
      { t: '滑行中身體保持直立、<b>壓腳趾</b> → 板子往 backside（背後）方向轉。', why: 'SGB、USSEA。', at: 1.5, short: '壓腳趾轉彎' },
      { t: '改<b>壓腳跟</b> → 往 frontside（面前）方向轉。', why: 'SGB、USSEA。', at: 4.5, short: '壓腳跟轉彎' },
      { t: '重心保持在板子正上方，往要轉的那邊傾；膝蓋彎、核心出力。', why: 'SKS、USSEA。', at: 1.5 },
      { t: '<b>眼睛看要轉去的方向，不要看板子。</b>頭往哪裡，身體就往哪裡。', why: 'SKS、SLAG。', at: 3 },
      { t: '左右交替，畫出 S 形。', why: 'USSEA。', at: 4.5 },
    ],
    mistakes: [
      { bad: '低頭看腳', fix: '看想去的地方（SLAG）' },
      { bad: '只扭上半身、腳沒壓', fix: '用腳趾或腳跟把重心壓在板緣（SKS）' },
    ],
    safety: ['空曠平地練 carve（USSEA）。'],
    goals: ['原地壓腳趾、壓腳跟各 10 次', '滑行中左右各轉 3 次', '陪滑模式左轉、右轉各 5 次'],
    camIntro: '原地練：膝蓋彎，看板頭方向，壓腳趾、壓腳跟',
    cam: 'nose',
    checks: () => [C.kneeBend(15), C.lookCam(50), C.noLookDown()],
    src: ['SGB', 'USSEA', 'SKS', 'SLAG'],
  },
  {
    id: 'tictac', icon: '〽️', name: 'Tic-tac', level: '第 6 課', stage: '第三階段：控板', motion: 'tictac', view: 'top',
    desc: '踩板尾翹起前輪，左右點地前進。原地或滑行都能練。',
    steps: [
      { t: '後腳踩<b>板尾</b>，前腳蓋住離自己最近的兩顆前螺絲。', why: 'SGB；SKS：前腳放在前螺絲後面、後腳踩板尾中央。', at: 0, short: '後腳板尾、前腳前螺絲' },
      { t: '壓板尾、身體微微後傾，<b>頭保持在板子中間上方</b>。', why: 'SGB。', at: 0.35, short: '壓板尾・頭在板子中間' },
      { t: '前輪抬起後往一邊移，<b>軀幹轉向行進方向</b>。', why: 'SGB、SKS。', at: 0.65, short: '前輪往一邊移、肩膀帶' },
      { t: '身體往前、放掉板尾壓力，把前輪放下。', why: 'SGB。', at: 0.95 },
      { t: '換另一邊，左右交替。先學會原地讓前輪「答答」點地，再加上肩膀和髖部轉動。', why: 'SLAG。', at: 1.55 },
      { t: '看前進方向。', why: 'SLAG。' },
    ],
    mistakes: [
      { bad: '整個人往後坐、頭跑出板子外', fix: '頭保持在板子中間上方（SGB）' },
      { bad: '只用腳扭', fix: '加上肩膀和髖部的轉動（SLAG）' },
    ],
    safety: ['先原地練，再加上滑行。'],
    goals: ['原地前輪左右點地 10 次', '鏡頭教練 tic-tac 轉 10 次', '滑行中連續 tic-tac 前進'],
    camIntro: '原地 tic-tac：頭保持在板子中間，肩膀左右轉',
    cam: 'front',
    checks: () => [C.headOverBoard(), C.noLookDown()],
    drill: { type: 'alt', deg: 7, label: '次轉身' },
    src: ['SGB', 'SKS', 'SLAG'],
  },
  {
    id: 'kickturn', icon: '🔄', name: 'Kick turn', level: '第 7 課', stage: '第三階段：控板', motion: 'kickturn', view: 'front',
    desc: '抬起板頭，用肩膀帶動，以後輪為軸轉向。',
    prep: '來源教的是斜坡上的 kick turn（SKS）。平地的逐步口令沒有找到權威來源；這裡的平地 90° 示範是依 tic-tac 和 SKS 原則延伸（本文分析）——先把 tic-tac 練熟再來。',
    steps: [
      { t: '腳位跟 tic-tac 一樣：後腳板尾、前腳在前螺絲附近。', why: '依 SGB tic-tac 腳位（本文分析）。', at: 0, short: '腳位同 tic-tac' },
      { t: '重心移到後腳，稍微抬起板頭。', why: 'SKS：稍微抬起板頭。', at: 1.0, short: '稍微抬起板頭' },
      { t: '<b>用肩膀帶動轉身</b>，板子跟著轉。', why: 'SKS。', at: 1.5, short: '肩膀帶動轉身' },
      { t: '轉到位後把前輪放下，膝蓋彎著吸收。', why: '（本文分析）', at: 2.4, short: '前輪放下' },
      { t: '斜坡版：滑到坡頂時稍微抬板頭，往左或右轉滿 180°。', why: 'SKS。' },
    ],
    mistakes: [{ bad: '只用腳扭板子', fix: '肩膀先轉，板子跟著來（SKS）' }],
    safety: ['斜坡之前先確定平地 tic-tac、轉彎、屈膝都穩了（SLAG 的 drop-in 前三問同理）。'],
    goals: ['原地 kick turn 90° 左右各 5 次', '滑行中 kick turn 90°'],
    src: ['SKS', 'SGB'],
  },
  {
    id: 'manual', icon: '⚖️', name: 'Manual', level: '第 8 課', stage: '第三階段：控板', motion: 'manual', view: 'q34',
    desc: '滑行中只用後輪平衡，板尾不碰地。',
    steps: [
      { t: '用舒服的速度滑。', why: 'SKS。', at: 0 },
      { t: '後腳踩板尾中央，前腳在前螺絲後面。', why: 'SKS。', at: 0.7, short: '後腳板尾中央' },
      { t: '壓板尾讓板頭抬起，<b>重心保持在後輪架上方</b>。', why: 'SKS。', at: 1.1, short: '重心在後輪架上方' },
      { t: '板尾不要碰地，越久越好。手臂打開幫忙平衡。', why: 'SKS（手臂為本文分析）。', at: 1.8, short: '板尾不碰地、撐越久越好' },
    ],
    mistakes: [{ bad: '壓太多，板尾磨地', fix: '重心在後輪架上方，不是板尾上（SKS）' }, { bad: '往後坐太多', fix: '往後摔的風險高——小幅度開始（本文分析）' }],
    safety: ['可能往後摔：一定戴安全帽，先在草地上感覺翹板的平衡點（本文分析）。'],
    goals: ['manual 撐 1 秒', 'manual 撐 2 秒', 'manual 撐過一個地磚'],
    src: ['SKS'],
  },
  {
    id: 'ollie', icon: '🚀', name: 'Ollie', level: '第 9 課', stage: '第四階段：跳起來', motion: 'ollie', view: 'q34',
    desc: '蹲 → 拍板尾 → 前腳往板頭刷 → 收膝 → 屈膝落地。先原地再滑行。',
    prep: '先在草地或地毯上原地練，或把輪子鎖緊讓輪子不轉；可以扶牆、欄杆（SLAG）。',
    motionNote: '慢動作 0.25× 看最清楚',
    steps: [
      { t: '前腳在板子<b>中間稍微偏前</b>，腳趾全部在板面上；後腳前腳掌踩板尾。', why: 'SLAG、SKS。', at: 0, short: '前腳中間偏前、後腳板尾' },
      { t: '<b>屈膝蹲下</b>。', why: 'SKS。研究：初學者下沉很慢、起跳前還會停頓；練 4 週後變成「蹲下立刻跳」的節奏（Walsh 2006）。', at: 0.7, short: '屈膝蹲下' },
      { t: '<b>用力拍板尾</b>，同時從後腳起跳。', why: 'SLAG。研究：拍板尾時地面推力峰值約 2.2 倍體重（Frederick 2006）。', at: 0.95, short: '用力拍板尾、起跳' },
      { t: '前腳用<b>側面</b>往板頭滑（刷），把板子帶起來拉平。', why: 'SLAG、SKS。研究：板子比身體先到最高點（Wood 2020）。', at: 1.12, short: '前腳側面往板頭刷' },
      { t: '<b>兩膝抬到一樣高</b>——想像膝蓋碰到胸口。', why: 'SLAG。研究：前膝彎越多，板子越高（Wood 2020）。', at: 1.32, short: '收膝：膝蓋碰胸口' },
      { t: '到最高點伸腿把板子往下壓，<b>落地屈膝吸收衝擊</b>。', why: 'SKS。研究：落地衝擊在 30–80 毫秒內升到約 4.7 倍體重（Frederick 2006）。', at: 1.66, short: '屈膝落地吸收' },
      { t: 'Ollie 跟「跳步（skipping）」是同一個節奏。', why: 'SLAG。' },
    ],
    mistakes: [
      { bad: '拍板尾不夠力', fix: '用力、快（SLAG）' },
      { bad: '前腳用腳尖往前推，沒有用側面刷', fix: '用鞋子側面往板頭滑（SLAG）' },
      { bad: '跳太低', fix: '後腳讓出空間、膝蓋碰胸口（SLAG）' },
      { bad: '蹲下去停住才跳', fix: '蹲下立刻跳，像反向跳（Walsh 2006）' },
      { bad: '落地膝蓋打直', fix: '屈膝吸收（SKS、Frederick 2006）' },
    ],
    safety: ['落地衝擊很大：膝蓋一定要彎，護具戴好（Frederick 2006、SKS）。', '研究中的關節角度差異極大，所以 App 不給你「標準角度」，只檢查有沒有做到（本文分析）。'],
    goals: ['草地上原地 ollie 動作 10 下（鏡頭教練）', '板子在原地跳離地面', '滑行中 ollie'],
    camIntro: '原地練 ollie 動作：蹲下，立刻跳，膝蓋收起來，屈膝落地',
    cam: 'nose',
    checks: () => [C.torso(45)],
    drill: { type: 'jump', crouch: 35, land: 20, label: '下 ollie' },
    src: ['SLAG', 'SKS', 'FRED', 'WALSH', 'WOOD'],
  },
];

// checks 寫成函式（要看當下 goofy/regular），這裡展開
for (const s of SKILLS) if (typeof s.checks === 'function') { const f = s.checks; Object.defineProperty(s, 'checks', { get: f }); }
