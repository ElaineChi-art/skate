// 滑伴 v2 · 主程式：關卡地圖（遊戲化）→ 關卡 → 手持小遊戲／腳位掃描／鏡頭教練／陪滑／問答
// 教學內容仍在 skills.js（每句有出處），這裡把它變成「玩」的關卡；原本的技巧頁變成「教練小抄」。
import { SKILLS, SAFETY, STANCE_QUIZ, SOURCES } from './skills.js';
import { MOTIONS } from './motions.js';
import { voice } from './voice.js';
import { sfx } from './sfx.js';
import { STAGES, WORLDS, progress, nextId } from './stages.js';
import { haptic, confetti } from './juice.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const store = {
  get: (k, d) => { try { const v = localStorage.getItem('sk_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => localStorage.setItem('sk_' + k, JSON.stringify(v)),
};
export function toast(msg, ms = 2200) { const t = h(`<div class="toast">${msg}</div>`); document.body.append(t); setTimeout(() => t.remove(), ms); }

const state = {
  stance: store.get('stance', null),      // 'regular' | 'goofy'
  done: store.get('done', {}),
  log: store.get('log', []),
};
const save = () => { store.set('stance', state.stance); store.set('done', state.done); store.set('log', state.log); };
export const isGoofy = () => state.stance === 'goofy';
export function logSession(kind, detail) { state.log.unshift({ at: Date.now(), kind, detail }); state.log = state.log.slice(0, 60); save(); }

// ── 分頁 ──
const pages = {};
for (const k of ['home', 'stage', 'play', 'foot', 'quiz', 'skill', 'cam', 'ride', 'me']) pages[k] = $('#p-' + k);
let current = 'home', leaveHook = null, backTo = null;
export function go(name, arg) {
  if (leaveHook) { try { leaveHook(); } catch (e) { console.warn(e); } leaveHook = null; }
  Object.values(pages).forEach((p) => p.classList.remove('on'));
  pages[name].classList.add('on'); current = name;
  const tab = { home: 'home', stage: 'home', play: 'home', quiz: 'home', skill: 'home', cam: 'home', ride: 'home', foot: 'foot', me: 'me' }[name];
  $$('nav.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === tab));
  document.body.classList.toggle('immersive', ['play', 'foot', 'cam'].includes(name));
  ({ home: renderHome, stage: renderStage, play: renderPlay, foot: renderFoot, quiz: renderQuiz, skill: renderSkill, cam: renderCam, ride: renderRide, me: renderMe })[name](arg);
  history.replaceState(null, '', '#' + name + (arg ? '/' + arg : ''));
  lastHash = location.hash;
}
$$('nav.tabs button').forEach((b) => b.addEventListener('click', () => { voice.unlock(); sfx.unlock(); go(b.dataset.go); }));
const app = () => ({ go, isGoofy, logSession, store });

// 原創教練角色「阿伴」（SVG，跟 3D 教練同配色：橘帽T、藍安全帽）
const COACH_SVG = `<svg viewBox="0 0 64 64" class="coachsvg" aria-hidden="true"><circle cx="32" cy="34" r="17" fill="#f1c7a5"/><path d="M13 31a19 19 0 0 1 38 0z" fill="#1d9bf0"/><rect x="13" y="29" width="38" height="4" rx="2" fill="#1478c0"/><circle cx="26" cy="37" r="2.4" fill="#111"/><circle cx="38" cy="37" r="2.4" fill="#111"/><path d="M26 44q6 5 12 0" stroke="#9a4a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M14 60q18-14 36 0z" fill="#ff6a2b"/></svg>`;

// ── 首頁：關卡地圖 ──
const TYPE_TAG = { hand: '📱 手持', foot: '📸 拍照', cam: '📷 鏡頭', ride: '🎧 口袋', quiz: '❓ 問答' };
function renderHome() {
  const p = pages.home; p.innerHTML = '';
  const L = progress.level(), cur = progress.current(), tot = progress.totalStars(), sk = progress.streak();
  p.append(h(`<div class="mhead">
    <div class="coachbubble">${COACH_SVG}<div class="bub"><b>阿伴教練</b>${greet(cur, sk)}</div></div>
    <div class="mstats"><span class="mchip">⭐ ${tot}/${STAGES.length * 3}</span><span class="mchip">🔥 ${sk} 天</span><span class="mchip lv">Lv${L.lv} ${L.title}<i style="width:${Math.round(L.pct * 100)}%"></i></span></div></div>`));
  if (!state.stance) {
    p.append(h(`<div class="hero"><h2>先找出你的站姿</h2><p>每個人天生有一隻腳習慣在前面。30 秒小測驗，遊戲和教練都會照你的方向。</p><button class="go" id="goQuiz">開始測驗</button></div>`));
    $('#goQuiz', p).onclick = () => go('me', 'quiz');
  }
  const hero = h(`<div class="hero cont"><div class="hl">繼續冒險</div><h2>${cur.icon} ${cur.id} ${cur.name}</h2><p>${TYPE_TAG[cur.type]}・${cur.how}</p><button class="go" id="goNext">▶ 開始</button></div>`);
  p.append(hero); $('#goNext', hero).onclick = () => { sfx.unlock(); go('stage', cur.id); };
  const map = h('<div class="map"><svg class="mpath"></svg></div>');
  const POS = [50, 76, 50, 24];
  let k = 0;
  for (const W of WORLDS) {
    const ws = STAGES.filter((s) => s.w === W.id); const got = ws.reduce((n, s) => n + progress.stage(s.id).stars, 0);
    map.append(h(`<div class="world" style="--wc:${W.color}"><span class="wi">${W.icon}</span><div><b>世界 ${W.id}・${W.name}</b><small>${W.sub}</small></div><span class="wst">⭐ ${got}/${ws.length * 3}</span></div>`));
    for (const s of ws) {
      const P = progress.stage(s.id), un = progress.unlocked(s.id), isCur = s.id === cur.id;
      const b = h(`<div class="node-row"><button class="node ${un ? '' : 'locked'} ${isCur ? 'cur' : ''} ${P.stars === 3 ? 'gold' : ''}" style="left:${POS[k % 4]}%;--wc:${W.color}" data-id="${s.id}">
        <span class="ni">${un ? s.icon : '🔒'}</span><span class="nst">${[0, 1, 2].map((i) => `<i class="${i < P.stars ? 'on' : ''}">★</i>`).join('')}</span>
        <span class="nl">${s.id} ${s.name}</span>${isCur ? '<span class="you">YOU</span>' : ''}</button></div>`);
      $('button', b).onclick = () => { if (!un) { sfx.miss(); toast('先過前一關（拿到 1 顆星）才會打開'); return; } sfx.unlock(); go('stage', s.id); };
      map.append(b); k++;
    }
  }
  p.append(map);
  requestAnimationFrame(() => drawPath(map));
  p.append(h(`<div class="src" style="margin-top:20px;text-align:center">教學內容依據滑板組織與運動醫學資料（每關「教練小抄」裡有出處）。<br>動作偵測是輔助，不能取代護具與真人教練。</div>`));
  milestone(sk);
  const cn = $('.node.cur', map); if (cn && sessionStorage.getItem('sk_scrolled') !== cur.id) { sessionStorage.setItem('sk_scrolled', cur.id); setTimeout(() => { if (cn.getBoundingClientRect().top > innerHeight * 0.75) cn.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 400); }
}
// 連續天數里程碑：只有里程碑那天才大慶祝（Duolingo 的做法：特別動畫留給里程碑）
const MILESTONES = [3, 7, 14, 30, 50, 100, 365];
function milestone(sk) {
  const d = progress.data; d.cele ||= [];
  if (!MILESTONES.includes(sk) || d.cele.includes(sk)) return;
  d.cele.push(sk); progress._set(d);
  const o = h(`<div class="celebrate"><div class="flame">🔥</div><h2>連續 ${sk} 天！</h2><p>${sk >= 30 ? '你已經是有習慣的滑板人了。' : sk >= 7 ? '一整個星期都有練，太強了！' : '連續三天，習慣開始成形了！'}<br>明天也來玩一關，火不要熄。</p><button class="btn pri huge" style="max-width:320px">繼續</button></div>`);
  document.body.append(o); sfx.fanfare(); haptic('win'); setTimeout(() => confetti({ n: 160 }), 200);
  voice.say(`連續 ${sk} 天，太棒了！`, { force: true });
  $('button', o).onclick = () => o.remove();
}
function greet(cur, sk) {
  if (!progress.data.plays) return '嗨！我是你的滑板教練。我們用玩的學，先從 1-1 站穩挑戰開始！';
  if (sk >= 2) return `連續 ${sk} 天了，超棒！今天挑戰 ${cur.id}「${cur.name}」？`;
  return `歡迎回來！下一關是 ${cur.id}「${cur.name}」。`;
}
function drawPath(map) {
  const svg = $('.mpath', map); const r0 = map.getBoundingClientRect();
  const pts = $$('.node', map).map((n) => { const r = n.getBoundingClientRect(); return [r.left - r0.left + r.width / 2, r.top - r0.top + r.height / 2, !n.classList.contains('locked')]; });
  svg.setAttribute('width', r0.width); svg.setAttribute('height', map.scrollHeight);
  svg.innerHTML = pts.slice(1).map((p, i) => { const q = pts[i]; const my = (q[1] + p[1]) / 2; return `<path d="M${q[0]},${q[1]} C${q[0]},${my} ${p[0]},${my} ${p[0]},${p[1]}" class="${p[2] ? 'on' : ''}"/>`; }).join('');
}

// ── 關卡介紹：3D 教練示範＋怎麼玩＋開始 ──
let stageView = null;
async function renderStage(id) {
  const s = STAGES.find((x) => x.id === id) || STAGES[0];
  const sk = SKILLS.find((x) => x.id === s.skill);
  const W = WORLDS.find((w) => w.id === s.w), P = progress.stage(s.id);
  const p = pages.stage; p.classList.add('full'); p.innerHTML = '';
  const el = h(`<div class="stagepage" style="--wc:${W.color}">
    <div class="stage sstage"><canvas id="sc"></canvas>
      <div class="top"><button class="round" id="back">‹</button><div class="title">世界 ${W.id}・${s.id}</div><button class="round" id="vo">${voice.on ? '🔊' : '🔇'}</button></div>
      <div class="cap"><span>阿伴教練示範：${sk?.name || ''}</span></div></div>
    <div class="sbody">
      <div class="sicon">${s.icon}</div><h2>${s.name}</h2>
      <div class="tags"><span class="mchip">${TYPE_TAG[s.type]}</span>${s.field ? '<span class="mchip warn">要真的滑</span>' : '<span class="mchip okc">原地・不會滾</span>'}<span class="mchip">${[0, 1, 2].map((i) => i < P.stars ? '★' : '☆').join('')}${P.best ? `・最佳 ${P.best.toLocaleString()}` : ''}</span></div>
      <p class="how">${s.how}</p>
      <div class="stars-need">⭐ 過關條件：${s.stars}</div>
      ${s.field ? '<div class="note warn">這關要真的滑：平坦、乾燥、沒有車的地方（滑板場最好），護具全戴。手機放口袋，不要邊滑邊看。</div>' : ''}
      <button class="btn pri huge" id="play">▶ 開始挑戰</button>
      <div class="btnrow"><button class="btn" id="cheat">📖 教練小抄</button>${['cam', 'ride', 'foot'].includes(s.type) && !P.stars ? '<button class="btn" id="skip">這關先跳過</button>' : ''}</div>
      <div class="src">小抄裡有每個步驟、常見錯誤和資料出處。</div>
    </div></div>`);
  p.append(el);
  $('#back', el).onclick = () => go('home');
  $('#vo', el).onclick = (e) => { voice.setOn(!voice.on); e.target.textContent = voice.on ? '🔊' : '🔇'; };
  $('#cheat', el).onclick = () => { backTo = s.id; go('skill', s.skill); };
  const sb = $('#skip', el); if (sb) sb.onclick = () => { progress.report(s.id, { skipped: true }); toast('已跳過，下一關打開了（之後可以回來拿星星）'); go('home'); };
  $('#play', el).onclick = () => {
    voice.unlock(); sfx.unlock();
    if (s.type === 'hand') go('play', s.id);
    else if (s.type === 'foot') go('foot', s.id);
    else if (s.type === 'quiz') go('quiz', s.id);
    else if (s.type === 'cam') go('cam', s.id);
    else if (s.type === 'ride') go('ride', s.id);
  };
  leaveHook = () => { p.classList.remove('full'); if (stageView) { stageView.dispose(); stageView = null; } };
  // 3D 教練晚一點才載入：先讓文字畫面出來
  setTimeout(async () => {
    if (current !== 'stage') return;
    try {
      const { Stage } = await import('./avatar.js'); if (current !== 'stage' || !$('#sc', el)) return;
      stageView = new Stage($('#sc', el)); stageView.setMirror(isGoofy()); stageView.play(MOTIONS[s.motion] || MOTIONS.stance); if (sk?.view) stageView.view(sk.view);
    } catch (e) { console.warn(e); }
  }, 60);
}

// ── 遊戲頁們（用到才載入）──
async function renderPlay(id) { const m = await import('./playpage.js'); leaveHook = await m.render(pages.play, id, app()); }
async function renderFoot(id) { const m = await import('./footpage.js'); leaveHook = await m.render(pages.foot, id, app()); }
async function renderQuiz(id) { const m = await import('./quiz.js'); leaveHook = await m.render(pages.quiz, id, app()); }
async function renderCam(id) {
  const st = STAGES.find((s) => s.id === id);
  let best = 0;
  const a = { ...app(), onRep: (n) => { best = Math.max(best, n); if (st && st.reps && n === st.reps[2]) { voice.say('三顆星！', { force: true }); } } };
  if (st) a.exit = () => go('stage', st.id);
  const m = await import('./campage.js');
  const leave = await m.render(pages.cam, st ? st.skill : id, a);
  leaveHook = () => { leave?.(); if (st && best) { const stars = best >= st.reps[2] ? 3 : best >= st.reps[1] ? 2 : best >= st.reps[0] ? 1 : 0; if (stars) { const r = progress.report(st.id, { stars, score: best * 100 }); toast(`${st.name}：${'★'.repeat(stars)}${r.unlocked ? '・解鎖下一關！' : ''}`); } } };
}
async function renderRide(id) {
  const st = STAGES.find((s) => s.id === id);
  let pct = 0;
  const a = { ...app(), mission: st?.mission, onMission: (mid, v) => { if (!st || mid !== st.mission) return; pct = Math.max(pct, v); } };
  const m = await import('./ridepage.js');
  const leave = await m.render(pages.ride, st ? st.skill : id, a);
  if (st) { const bk = h(`<div class="btnrow"><button class="btn" id="bk">‹ 回關卡</button></div>`); pages.ride.prepend(bk); $('#bk', bk).onclick = () => go('stage', st.id); }
  leaveHook = () => { leave?.(); if (st && pct > 0) { const stars = st.mission === 'push3stop' ? Math.round(pct * 3) : pct >= 1 ? 3 : pct >= 0.6 ? 2 : pct >= 0.3 ? 1 : 0; if (stars) { const r = progress.report(st.id, { stars, score: Math.round(pct * 1000) }); toast(`${st.name}：${'★'.repeat(stars)}${r.unlocked ? '・解鎖下一關！' : ''}`); } } };
}

// ── 教練小抄（原本的技巧頁：3D 示範＋步驟＋常見錯誤＋出處）──
let stage = null;
async function getStage(canvas) {
  const { Stage } = await import('./avatar.js');
  if (stage) stage.dispose();
  stage = new Stage(canvas);
  return stage;
}
async function renderSkill(id) {
  const s = SKILLS.find((x) => x.id === id) || SKILLS[0];
  const p = pages.skill; p.classList.add('full');
  p.innerHTML = '';
  const el = h(`<div class="skillpage">
    <div class="stage"><canvas id="sc"></canvas>
      <div class="top"><button class="round" id="back">‹</button><div class="title">${s.icon} ${s.name}</div><button class="round" id="vo">${voice.on ? '🔊' : '🔇'}</button></div>
      <div class="cap"><span id="cap">${s.motionNote || '拖曳可旋轉、雙指可縮放'}</span></div>
      <div class="ctrl">
        <button class="chip" id="pp">⏸</button>
        <button class="chip" data-sp="0.25">0.25×</button><button class="chip" data-sp="0.5">0.5×</button><button class="chip on" data-sp="1">1×</button>
        <button class="chip" data-v="front">正面</button><button class="chip" data-v="q34">斜前</button><button class="chip" data-v="side">側面</button><button class="chip" data-v="low">看腳</button><button class="chip" data-v="top">俯視</button><button class="chip" data-v="back">背面</button>
      </div></div>
    <div class="skillbody">
      <div class="tabs2"><button class="on" data-t="steps">步驟</button><button data-t="mist">常見錯誤</button><button data-t="safe">安全</button><button data-t="src">出處</button></div>
      <div id="tbody"></div>
    </div></div>`);
  p.append(el);
  $('#back', el).onclick = () => (backTo ? go('stage', backTo) : go('home'));
  $('#vo', el).onclick = (e) => { voice.setOn(!voice.on); e.target.textContent = voice.on ? '🔊' : '🔇'; };
  const st = await getStage($('#sc', el));
  st.setMirror(isGoofy());
  st.play(MOTIONS[s.motion]);
  if (s.view) st.view(s.view);
  $('#pp', el).onclick = (e) => { st.playing = !st.playing; e.target.textContent = st.playing ? '⏸' : '▶︎'; };
  $$('[data-sp]', el).forEach((b) => b.onclick = () => { st.speed = +b.dataset.sp; $$('[data-sp]', el).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('[data-v]', el).forEach((b) => b.onclick = () => st.view(b.dataset.v));
  // 依動畫時間顯示目前在做哪一步
  const marks = s.steps.map((x, i) => ({ i, at: x.at })).filter((x) => x.at != null);
  st.onFrame = (t) => {
    if (!marks.length) return;
    const dur = st.clip.dur; const tt = st.clip.loop ? t % dur : Math.min(t, dur);
    let cur = marks[0]; for (const m of marks) if (tt >= m.at) cur = m;
    if (cur.i !== st._stepShown) {
      st._stepShown = cur.i;
      $('#cap', el).textContent = s.steps[cur.i].short || s.steps[cur.i].t;
      $$('.step', el).forEach((x, j) => x.classList.toggle('on', j === cur.i));
    }
  };
  const tbody = $('#tbody', el);
  const tabs = {
    steps: () => {
      const d = state.done[s.id] || { steps: [] };
      const box = h('<div></div>');
      if (s.prep) box.append(h(`<div class="note">${s.prep}</div>`));
      s.steps.forEach((x, i) => {
        const row = h(`<div class="step"><div class="n">${i + 1}</div><div class="tx">${x.t}${x.why ? `<small>${x.why}</small>` : ''}</div></div>`);
        row.onclick = () => { voice.unlock(); voice.say(x.say || x.t.replace(/<[^>]+>/g, ''), { force: true, urgent: true }); if (x.at != null) { st.t = x.at; } };
        box.append(row);
      });
      const btns = h(`<div class="btnrow"><button class="btn" id="talk">🔊 跟著唸一遍</button>${backTo ? '<button class="btn pri" id="toStage">🎮 回到關卡</button>' : ''}</div>`);
      box.append(btns);
      const tsb = $('#toStage', btns); if (tsb) tsb.onclick = () => go('stage', backTo);
      box.append(h(`<div class="sec">我做到了</div>`));
      const goals = h('<div class="card"></div>');
      (s.goals || []).forEach((g, i) => {
        const c = h(`<label class="check"><input type="checkbox" ${d.steps.includes(i) ? 'checked' : ''}> ${g}</label>`);
        $('input', c).onchange = (e) => {
          const dd = state.done[s.id] || { steps: [] };
          dd.steps = e.target.checked ? [...new Set([...dd.steps, i])] : dd.steps.filter((x) => x !== i);
          dd.passed = dd.steps.length >= (s.goals || []).length;
          state.done[s.id] = dd; save();
          if (dd.passed) { toast(`🎉 ${s.name} 過關！`); voice.say(`恭喜，${s.name}過關`, { force: true }); logSession('pass', s.name); }
        };
        goals.append(c);
      });
      box.append(goals);
      tbody.replaceChildren(box);
      $('#talk', box).onclick = async () => {
        voice.unlock();
        for (let i = 0; i < s.steps.length; i++) {
          if (current !== 'skill') return;
          $$('.step', box).forEach((x, j) => x.classList.toggle('on', j === i));
          if (s.steps[i].at != null) st.t = s.steps[i].at;
          await speakWait(s.steps[i].say || s.steps[i].t.replace(/<[^>]+>/g, ''));
        }
      };
    },
    mist: () => {
      const box = h('<div></div>');
      (s.mistakes || []).forEach((m) => box.append(h(`<div class="mist"><b>✗ ${m.bad}</b><span class="fix">✓ ${m.fix}</span></div>`)));
      tbody.replaceChildren(box);
    },
    safe: () => {
      const box = h('<div></div>');
      (s.safety || []).forEach((x) => box.append(h(`<div class="note warn">${x}</div>`)));
      box.append(h(`<div class="note">通用：${SAFETY.short}</div>`));
      tbody.replaceChildren(box);
    },
    src: () => {
      const box = h('<div class="src"></div>');
      (s.src || []).forEach((k) => { const r = SOURCES[k]; if (r) box.append(h(`<div>・<a href="${r.url}" target="_blank" rel="noopener">${r.name}</a></div>`)); });
      box.append(h('<div style="margin-top:8px">標示（本文分析）者為依據上述資料整理的教學建議，非來源原文。</div>'));
      tbody.replaceChildren(box);
    },
  };
  $$('.tabs2 button', el).forEach((b) => b.onclick = () => { $$('.tabs2 button', el).forEach((x) => x.classList.toggle('on', x === b)); tabs[b.dataset.t](); });
  tabs.steps();
  leaveHook = () => { p.classList.remove('full'); voice.stop(); backTo = null; };
}
function speakWait(text) {
  return new Promise((res) => {
    if (!voice.on || !('speechSynthesis' in window)) return setTimeout(res, 1500);
    const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; if (voice.voice) u.voice = voice.voice; u.rate = voice.rate;
    u.onend = () => setTimeout(res, 500); u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}


// ── 我的 ──
// ── 我的 ──
function renderMe(sub) {
  const p = pages.me; p.innerHTML = '';
  p.append(h(`<div class="hello"><div><h1>我的</h1><div class="sub">成就・站姿・安全・設定・紀錄</div></div></div>`));
  const L0 = progress.level();
  p.append(h(`<div class="card"><h3>🏆 成就</h3><div class="grid3" style="margin:6px 0 0">
    <div class="stat"><b>${progress.totalStars()}</b><span>⭐ / ${STAGES.length * 3}</span></div>
    <div class="stat"><b>${progress.streak()}</b><span>🔥 連續天數</span></div>
    <div class="stat"><b>Lv${L0.lv}</b><span>${L0.title}</span></div></div>
    <div class="note">玩過 ${progress.data.plays} 次・累積經驗 ${progress.data.xp}</div></div>`));
  // 站姿
  const sc = h(`<div class="card" id="quizcard"><h3>站姿</h3><div class="seg"><button data-s="regular">Regular 左腳在前</button><button data-s="goofy">Goofy 右腳在前</button></div><div class="quiz"></div></div>`);
  const paint = () => $$('[data-s]', sc).forEach((b) => b.classList.toggle('on', b.dataset.s === state.stance));
  $$('[data-s]', sc).forEach((b) => b.onclick = () => { state.stance = b.dataset.s; save(); paint(); toast('已設定，教練示範會照這個方向'); });
  paint();
  const qz = $('.quiz', sc);
  const startQuiz = () => {
    const ans = {}; qz.innerHTML = `<div class="note">${STANCE_QUIZ.intro}</div>`;
    STANCE_QUIZ.qs.forEach((q, i) => {
      const box = h(`<div><div class="q">${i + 1}. ${q.q}</div><div class="seg"><button data-a="L">${q.L}</button><button data-a="R">${q.R}</button></div></div>`);
      $$('[data-a]', box).forEach((b) => b.onclick = () => {
        ans[i] = b.dataset.a; $$('[data-a]', box).forEach((x) => x.classList.toggle('on', x === b));
        if (Object.keys(ans).length === STANCE_QUIZ.qs.length) {
          const goofyVotes = Object.values(ans).filter((a, j) => STANCE_QUIZ.qs[j].goofyIf === a).length;
          const res = goofyVotes * 2 > STANCE_QUIZ.qs.length ? 'goofy' : 'regular';
          state.stance = res; save(); paint();
          const r = h(`<div class="note warn" style="margin-top:12px">結果：<b>${res === 'goofy' ? 'Goofy（右腳在前）' : 'Regular（左腳在前）'}</b>。${STANCE_QUIZ.outro}</div>`);
          qz.append(r); voice.say(res === 'goofy' ? '你是 Goofy，右腳在前' : '你是 Regular，左腳在前', { force: true });
        }
      });
      qz.append(box);
    });
  };
  const qb = h('<div class="btnrow"><button class="btn pri">做站姿小測驗</button></div>'); $('button', qb).onclick = startQuiz; sc.append(qb);
  p.append(sc);
  if (sub === 'quiz') { startQuiz(); setTimeout(() => sc.scrollIntoView({ behavior: 'smooth' }), 50); }
  // 安全
  const sf = h(`<div class="card" id="safety"><h3>⛑ 上板前檢查</h3></div>`);
  const chk = store.get('gear', {});
  SAFETY.gear.forEach((g, i) => { const c = h(`<label class="check"><input type="checkbox" ${chk[i] ? 'checked' : ''}> ${g}</label>`); $('input', c).onchange = (e) => { chk[i] = e.target.checked; store.set('gear', chk); }; sf.append(c); });
  SAFETY.notes.forEach((n) => sf.append(h(`<div class="note">${n}</div>`)));
  p.append(sf);
  if (sub === 'safety') setTimeout(() => sf.scrollIntoView({ behavior: 'smooth' }), 50);
  // 設定
  const st = h(`<div class="card"><h3>設定</h3>
    <label class="check"><input type="checkbox" id="vo" ${voice.on ? 'checked' : ''}> 語音教練</label>
    <label class="check"><input type="checkbox" id="sfxo" ${sfx.on ? 'checked' : ''}> 遊戲音效</label>
    <div class="q" style="margin:10px 0 6px;font-size:14px">手持遊戲靈敏度（球跑太慢就調高）</div><div class="seg" id="sens"><button data-v="0.75">低</button><button data-v="1">中</button><button data-v="1.4">高</button></div>
    <div class="q" style="margin:10px 0 6px;font-size:14px">語速</div><div class="seg" id="rate"><button data-r="0.9">慢</button><button data-r="1.05">一般</button><button data-r="1.2">快</button></div>
    <div class="btnrow"><button class="btn" id="test">🔊 試聽</button><button class="btn" id="reset">重設進度</button><button class="btn" id="recal">安全提醒再看一次</button></div></div>`);
  $('#vo', st).onchange = (e) => voice.setOn(e.target.checked);
  $('#sfxo', st).onchange = (e) => sfx.setOn(e.target.checked);
  const ps = () => $$('[data-v]', st).forEach((b) => b.classList.toggle('on', +b.dataset.v === progress.sens)); ps();
  $$('[data-v]', st).forEach((b) => b.onclick = () => { progress.sens = +b.dataset.v; ps(); });
  const pr = () => $$('[data-r]', st).forEach((b) => b.classList.toggle('on', +b.dataset.r === voice.rate)); pr();
  $$('[data-r]', st).forEach((b) => b.onclick = () => { voice.rate = +b.dataset.r; localStorage.setItem('sk_rate', voice.rate); pr(); });
  $('#recal', st).onclick = () => { const d = progress.data; delete d.safety; progress._set(d); toast('下次開始手持遊戲時會再顯示'); };
  $('#test', st).onclick = () => { voice.unlock(); voice.say('膝蓋微彎，眼睛看前面，放輕鬆', { force: true }); };
  $('#reset', st).onclick = () => { if (confirm('確定把所有關卡星星和進度歸零？')) { state.done = {}; save(); progress.reset(); toast('已重設'); } };
  p.append(st);
  // 紀錄
  const lg = h(`<div class="card"><h3>練習紀錄</h3><div class="log"></div></div>`);
  const L = $('.log', lg);
  if (!state.log.length) L.append(h('<div>還沒有紀錄，去練一招吧</div>'));
  state.log.slice(0, 20).forEach((x) => L.append(h(`<div><span>${x.kind === 'pass' ? '🎉 過關' : x.kind === 'game' ? '🎮' : x.kind === 'ride' ? '🛹 陪滑' : '📷 鏡頭'}・${x.detail}</span><span>${new Date(x.at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}</span></div>`)));
  p.append(lg);
  // 來源
  const so = h(`<div class="card"><h3>資料來源</h3><div class="src"></div></div>`);
  Object.values(SOURCES).forEach((r) => $('.src', so).append(h(`<div>・<a href="${r.url}" target="_blank" rel="noopener">${r.name}</a></div>`)));
  p.append(so);
  p.append(h('<div class="src" style="text-align:center;margin:16px 0">滑伴 v2.0・感測與影像只在手機上分析，不上傳</div>'));
}


// ── 啟動 ──
let lastHash = null;
const route = () => {
  if (location.hash === lastHash) return;
  const [pg, arg] = (location.hash.slice(1) || 'home').split('/');
  go(pages[pg] ? pg : 'home', arg); lastHash = location.hash;
};
addEventListener('hashchange', route);
route();
window.__skOK?.();
window.__progress = progress;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');
