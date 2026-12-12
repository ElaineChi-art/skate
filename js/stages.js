// 滑伴 · 關卡地圖：把 skills.js 的教學內容變成一關一關可以「玩」的挑戰。
// type：hand = 手持感測小遊戲（games.js）、foot = 腳位掃描、cam = 鏡頭教練、ride = 陪滑（口袋）、quiz = 安全問答
// 星星門檻是本 App 自訂的遊戲難度（本文分析），不是運動標準。
export const WORLDS = [
  { id: 1, name: '草地新手村', sub: '原地・板子不會滾（草地／地毯）', color: '#23d18b', icon: '🌱' },
  { id: 2, name: '平地巡航道', sub: '學推、學停、學轉彎', color: '#3aa0ff', icon: '🛣️' },
  { id: 3, name: '控板道場', sub: 'Tic-tac・Kick turn・Manual', color: '#a970ff', icon: '🥋' },
  { id: 4, name: '起跳天台', sub: 'Ollie！', color: '#ff6a2b', icon: '🚀' },
];

export const STAGES = [
  // ── 世界 1 ──
  { id: '1-1', w: 1, icon: '🎯', name: '站穩挑戰', type: 'hand', game: 'balance', skill: 'stance', motion: 'stance',
    how: '手機雙手拿在胸前、手肘夾緊。站上板子，讓小球留在中間的圈圈裡。', stars: '圈內時間 50% / 70% / 85%' },
  { id: '1-2', w: 1, icon: '👟', name: '腳位掃描：站板', type: 'foot', preset: 'ride', skill: 'stance', motion: 'stance',
    how: '拍一張你站在板子上的照片，教練幫你看兩腳是不是踩在螺絲上方。', stars: '兩腳都對 = 3 星' },
  { id: '1-3', w: 1, icon: '🪑', name: '蹲站節奏', type: 'hand', game: 'squat', skill: 'stance', motion: 'stance',
    how: '聽到「蹲」就屈膝蹲下，「起」就站起來，跟著拍子。', stars: '對拍次數 4 / 6 / 8（共 8 拍）' },
  { id: '1-4', w: 1, icon: '🤸', name: '安全跌倒問答', type: 'quiz', skill: 'fall', motion: 'runout',
    how: '快摔倒了怎麼辦？選出教練會做的那個。', stars: '答對 4 / 5 / 6 題' },
  { id: '1-5', w: 1, icon: '📷', name: '鏡頭教練：站姿', type: 'cam', skill: 'stance', motion: 'stance', reps: [1, 2, 3],
    how: '手機立在地上，教練看你的膝蓋和視線，站穩 5 秒算一次。', stars: '站穩 1 / 2 / 3 次' },
  // ── 世界 2 ──
  { id: '2-1', w: 2, icon: '🔵', name: '平衡球：壓腳趾腳跟', type: 'hand', game: 'targets', skill: 'carve', motion: 'carve',
    how: '目標圈會出現在前後左右，身體傾過去把小球送進圈圈、停 1 秒。', stars: '45 秒內命中 5 / 8 / 11 個' },
  { id: '2-2', w: 2, icon: '👟', name: '腳位掃描：推板', type: 'foot', preset: 'push', skill: 'push', motion: 'push',
    how: '前腳蓋住前面兩顆螺絲、約 45°。拍照讓教練幫你看。', stars: '前腳對 = 3 星' },
  { id: '2-3', w: 2, icon: '🦶', name: '推板 20 下', type: 'ride', mission: 'push20', skill: 'push', motion: 'push', field: true,
    how: '手機放口袋（螢幕亮著）、戴耳機，教練數你推了幾下。', stars: '完成 30% / 60% / 100%' },
  { id: '2-4', w: 2, icon: '🛑', name: '推 3 下→停', type: 'ride', mission: 'push3stop', skill: 'brake', motion: 'brake', field: true,
    how: '推 3 下、滑一下、用腳煞停。做 3 輪。', stars: '完成 1 / 2 / 3 輪' },
  { id: '2-5', w: 2, icon: '🏁', name: '彎道滑行', type: 'hand', game: 'carve', skill: 'carve', motion: 'carve',
    how: '畫面上的板子自己往前滑，你壓腳趾／壓腳跟讓它穿過旗門。原地玩就好。', stars: '穿過旗門 8 / 12 / 15（共 16 個）' },
  { id: '2-6', w: 2, icon: '↪️', name: '實地轉彎 左5右5', type: 'ride', mission: 'turns', skill: 'carve', motion: 'carve', field: true,
    how: '真的滑起來，左轉 5 次、右轉 5 次。手機放口袋。', stars: '完成 30% / 60% / 100%' },
  // ── 世界 3 ──
  { id: '3-1', w: 3, icon: '〽️', name: 'Tic-tac 節拍器', type: 'hand', game: 'tictac', skill: 'tictac', motion: 'tictac',
    how: '跟著節拍左右轉肩膀（板頭跟著擺）。先不上板、站在地上玩也可以。', stars: '對拍 8 / 12 / 14（共 16 拍）' },
  { id: '3-2', w: 3, icon: '📷', name: '鏡頭教練：Tic-tac', type: 'cam', skill: 'tictac', motion: 'tictac', reps: [4, 7, 10],
    how: '手機立在地上拍你正面，原地 tic-tac，教練數你轉了幾次。', stars: '轉 4 / 7 / 10 次' },
  { id: '3-3', w: 3, icon: '🔄', name: 'Kick turn 轉盤', type: 'hand', game: 'kickturn', skill: 'kickturn', motion: 'kickturn',
    how: '重心放後腳、用肩膀帶動轉 90°，停進綠色區。左右輪流。', stars: '成功 3 / 4 / 6 次（共 6 次）' },
  { id: '3-4', w: 3, icon: '⚖️', name: '翹板平衡', type: 'hand', game: 'manual', skill: 'manual', motion: 'manual',
    how: '重心往板尾移，讓指針停在綠色帶——太少板頭不起來，太多板尾會磨地。', stars: '綠帶時間 40% / 60% / 75%' },
  // ── 世界 4 ──
  { id: '4-1', w: 4, icon: '👟', name: '腳位掃描：Ollie', type: 'foot', preset: 'ollie', skill: 'ollie', motion: 'ollie',
    how: '後腳前腳掌踩板尾、前腳在板子中間稍微偏前。拍照讓教練看。', stars: '兩腳都對 = 3 星' },
  { id: '4-2', w: 4, icon: '🎵', name: '蹲—跳節奏', type: 'hand', game: 'ollie', skill: 'ollie', motion: 'ollie',
    how: '聽「蹲」→「跳」：蹲下立刻跳，不要停在下面。先不上板、在草地上跳。', stars: '對拍 3 / 5 / 7（共 8 跳）' },
  { id: '4-3', w: 4, icon: '📷', name: '鏡頭教練：Ollie 動作', type: 'cam', skill: 'ollie', motion: 'ollie', reps: [3, 6, 10],
    how: '手機立在地上，原地做 ollie 動作，教練數「蹲→跳→屈膝落地」。', stars: '做 3 / 6 / 10 下' },
];

// ── 進度（全部存在手機） ──
const K = 'sk_game';
const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
let P = load();
P.stages ||= {}; P.days ||= []; P.xp ||= 0; P.plays ||= 0;
const save = () => localStorage.setItem(K, JSON.stringify(P));
export const progress = {
  get data() { return P; },
  stage(id) { return P.stages[id] || { stars: 0, best: 0, plays: 0 }; },
  // 回傳：{ newStars, newBest, unlocked }
  report(id, { stars = 0, score = 0, skipped = false } = {}) {
    const s = this.stage(id); const before = s.stars; const wasNextUnlocked = this.unlocked(nextId(id));
    s.plays = (s.plays || 0) + 1;
    if (skipped) s.skipped = true;
    s.stars = Math.max(s.stars || 0, stars); const newBest = score > (s.best || 0); s.best = Math.max(s.best || 0, score);
    P.stages[id] = s; P.plays++; P.xp += Math.round(score / 10) + stars * 50;
    const today = new Date().toLocaleDateString('sv');   // YYYY-MM-DD（本地時間）
    if (!P.days.includes(today)) P.days.push(today); P.days = P.days.slice(-120);
    save();
    return { newStars: Math.max(0, s.stars - before), newBest, unlocked: !wasNextUnlocked && this.unlocked(nextId(id)) ? nextId(id) : null };
  },
  unlocked(id) {
    if (!id) return false;
    const i = STAGES.findIndex((s) => s.id === id); if (i <= 0) return true;
    const prev = this.stage(STAGES[i - 1].id); return (prev.stars || 0) > 0 || !!prev.skipped;
  },
  totalStars() { return STAGES.reduce((n, s) => n + (this.stage(s.id).stars || 0), 0); },
  streak() {
    const set = new Set(P.days); let n = 0; const d = new Date();
    if (!set.has(d.toLocaleDateString('sv'))) d.setDate(d.getDate() - 1);   // 今天還沒玩，算到昨天
    while (set.has(d.toLocaleDateString('sv'))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  level() { const xp = P.xp; const lv = Math.floor(Math.sqrt(xp / 120)) + 1; const a = (lv - 1) ** 2 * 120, b = lv ** 2 * 120; return { lv, pct: (xp - a) / (b - a), title: TITLES[Math.min(TITLES.length - 1, lv - 1)] }; },
  current() { return STAGES.find((s) => this.unlocked(s.id) && !this.stage(s.id).stars && !this.stage(s.id).skipped) || STAGES[STAGES.length - 1]; },
  reset() { P = { stages: {}, days: [], xp: 0, plays: 0 }; save(); },
  _set(d) { P = d; save(); },
  seenSafety: () => !!P.safety, setSafety() { P.safety = Date.now(); save(); },
  get sens() { return P.sens || 1; }, set sens(v) { P.sens = v; save(); },
};
export function nextId(id) { const i = STAGES.findIndex((s) => s.id === id); return STAGES[i + 1]?.id || null; }
const TITLES = ['板子新手', '草地練習生', '螺絲踩穩人', '推板見習生', '巡航小隊員', '彎道玩家', 'Tic-tac 達人', '轉板高手', '平衡大師', 'Ollie 挑戰者', '滑板帥哥美女'];
